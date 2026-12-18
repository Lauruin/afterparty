import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import type { z } from 'zod'
import { type Ingest, ingestSchema, SCHEMA_VERSION } from './ingest.ts'
import { ITEM_TYPES, type Item, type ItemType, itemSchema } from './items.ts'
import { type Overrides, overridesSchema } from './overrides.ts'
import { type PackJson, packSchema } from './pack.ts'

export type Issue = {
  /** Stable machine-readable rule code, e.g. "schema", "sha-mismatch". */
  code: string
  message: string
  /** File relative to the pack directory. */
  file?: string
  itemId?: string
}

export type PackRuntime = {
  dir: string
  slug: string
  ingest: Ingest
  pack: PackJson
  /** Active items (generated + manual, overrides applied, disabled removed). */
  items: Item[]
  /** Items disabled in overrides.json, kept for Studio. */
  disabledItems: Item[]
  overrides: Overrides | null
  /** Override ids that match no item (ignored). */
  orphanedOverrides: string[]
}

export class PackLoadError extends Error {
  readonly issues: Issue[]
  constructor(dir: string, issues: Issue[]) {
    const first = issues
      .slice(0, 5)
      .map((i) => `  - ${i.message}`)
      .join('\n')
    super(`Cannot load pack ${dir}: ${issues.length} error(s)\n${first}`)
    this.name = 'PackLoadError'
    this.issues = issues
  }
}

/** Everything read from disk, schema-checked, overrides applied. Input of semantic validation. */
export type ReadResult = {
  dir: string
  ingest: Ingest | null
  pack: PackJson | null
  overrides: Overrides | null
  /** All effective items (active and disabled), generated first then manual. */
  allItems: Item[]
  disabledIds: Set<string>
  /** Where each item came from, for error messages. */
  itemFile: Map<Item, string>
  orphanedOverrides: string[]
  errors: Issue[]
  warnings: Issue[]
}

function formatPath(path: PropertyKey[]): string {
  let out = ''
  for (const p of path) {
    if (typeof p === 'number') out += `[${p}]`
    else out += out ? `.${String(p)}` : String(p)
  }
  return out
}

function schemaIssues(error: z.ZodError, file: string, label = '', itemId?: string): Issue[] {
  return error.issues.map((i) => {
    const path = formatPath(i.path)
    const where = [label, path].filter(Boolean).join(' ')
    const issue: Issue = {
      code: 'schema',
      file,
      message: `${file}: ${where ? `${where}: ` : ''}${i.message}`,
    }
    if (itemId) issue.itemId = itemId
    return issue
  })
}

type Json = { ok: true; value: unknown } | { ok: false }

function readJson(dir: string, file: string, errors: Issue[], required: boolean): Json {
  const path = join(dir, file)
  if (!existsSync(path)) {
    if (required) errors.push({ code: 'missing-file', file, message: `${file}: file not found` })
    return { ok: false }
  }
  try {
    return { ok: true, value: JSON.parse(readFileSync(path, 'utf8')) }
  } catch (e) {
    const detail = e instanceof Error ? e.message : String(e)
    errors.push({ code: 'invalid-json', file, message: `${file}: invalid JSON (${detail})` })
    return { ok: false }
  }
}

/** Reads a versioned document; checks schemaVersion before the full schema (rule 1). */
function parseDoc<S extends z.ZodType>(
  json: Json,
  schema: S,
  file: string,
  errors: Issue[],
): z.infer<S> | null {
  if (!json.ok) return null
  const v = json.value
  if (typeof v === 'object' && v !== null && !Array.isArray(v) && 'schemaVersion' in v) {
    const sv = (v as { schemaVersion: unknown }).schemaVersion
    if (sv !== SCHEMA_VERSION) {
      errors.push({
        code: 'schema-version',
        file,
        message: `${file}: unsupported schemaVersion ${JSON.stringify(sv)} (supported: ${SCHEMA_VERSION})`,
      })
      return null
    }
  }
  const r = schema.safeParse(v)
  if (!r.success) {
    errors.push(...schemaIssues(r.error, file))
    return null
  }
  return r.data
}

function itemLabel(raw: unknown): string | undefined {
  if (typeof raw === 'object' && raw !== null && 'id' in raw && typeof raw.id === 'string') {
    return raw.id
  }
  return undefined
}

/** Reads and schema-checks a pack directory (no cross-file rules). Never throws on bad content. */
export function readPack(dirInput: string): ReadResult {
  const dir = resolve(dirInput)
  const errors: Issue[] = []
  const warnings: Issue[] = []
  const itemFile = new Map<Item, string>()

  const ingest = parseDoc(
    readJson(dir, 'ingest.json', errors, true),
    ingestSchema,
    'ingest.json',
    errors,
  )
  const pack = parseDoc(readJson(dir, 'pack.json', errors, true), packSchema, 'pack.json', errors)

  const generated: Item[] = []
  const itemsDir = join(dir, 'items')
  const files = existsSync(itemsDir)
    ? readdirSync(itemsDir)
        .filter((f) => f.endsWith('.json'))
        .sort()
    : []
  for (const f of files) {
    const file = `items/${f}`
    const fileType = f.slice(0, -'.json'.length)
    if (!(ITEM_TYPES as readonly string[]).includes(fileType)) {
      errors.push({
        code: 'unknown-item-file',
        file,
        message: `${file}: unknown item type "${fileType}" (expected one of ${ITEM_TYPES.join(', ')})`,
      })
      continue
    }
    const json = readJson(dir, file, errors, true)
    if (!json.ok) continue
    if (!Array.isArray(json.value)) {
      errors.push({ code: 'schema', file, message: `${file}: expected a JSON array of items` })
      continue
    }
    json.value.forEach((raw: unknown, i: number) => {
      const r = itemSchema.safeParse(raw)
      if (!r.success) {
        const id = itemLabel(raw)
        errors.push(...schemaIssues(r.error, file, `[${i}] ${id ?? ''}`.trim(), id))
        return
      }
      if (r.data.type !== (fileType as ItemType)) {
        errors.push({
          code: 'file-type-mismatch',
          file,
          itemId: r.data.id,
          message: `${file}: item ${r.data.id} has type "${r.data.type}" but the file holds "${fileType}" items`,
        })
        return
      }
      generated.push(r.data)
      itemFile.set(r.data, file)
    })
  }

  const overrides = parseDoc(
    readJson(dir, 'overrides.json', errors, false),
    overridesSchema,
    'overrides.json',
    errors,
  )

  const manual = overrides?.manualItems ?? []
  for (const m of manual) itemFile.set(m, 'overrides.json')

  const byId = new Map<string, Item>()
  for (const it of [...generated, ...manual]) if (!byId.has(it.id)) byId.set(it.id, it)

  const disabledIds = new Set<string>()
  const orphanedOverrides: string[] = []
  const replaced = new Map<Item, Item>()
  for (const [id, ov] of Object.entries(overrides?.items ?? {})) {
    const base = byId.get(id)
    if (!base) {
      orphanedOverrides.push(id)
      warnings.push({
        code: 'orphaned-override',
        file: 'overrides.json',
        itemId: id,
        message: `overrides.json: override for unknown item "${id}" is ignored`,
      })
      continue
    }
    if (ov.status === 'disabled') disabledIds.add(id)
    if (ov.patch) {
      const merged = { ...base, ...ov.patch }
      const r = itemSchema.safeParse(merged)
      if (!r.success) {
        errors.push(...schemaIssues(r.error, 'overrides.json', `patch of ${id}`, id))
      } else if (r.data.id !== base.id || r.data.type !== base.type) {
        errors.push({
          code: 'override-invalid',
          file: 'overrides.json',
          itemId: id,
          message: `overrides.json: patch of ${id} must not change "id" or "type"`,
        })
      } else {
        replaced.set(base, r.data)
        itemFile.set(r.data, itemFile.get(base) ?? 'overrides.json')
      }
    }
  }
  const allItems = [...generated, ...manual].map((it) => replaced.get(it) ?? it)

  return {
    dir,
    ingest,
    pack,
    overrides,
    allItems,
    disabledIds,
    itemFile,
    orphanedOverrides,
    errors,
    warnings,
  }
}

/** Loads a pack for playing. Throws `PackLoadError` if any file is missing or invalid. */
export function loadPack(dirInput: string): PackRuntime {
  const r = readPack(dirInput)
  if (r.errors.length > 0 || !r.ingest || !r.pack) {
    throw new PackLoadError(r.dir, r.errors)
  }
  const items: Item[] = []
  const disabledItems: Item[] = []
  for (const it of r.allItems) (r.disabledIds.has(it.id) ? disabledItems : items).push(it)
  return {
    dir: r.dir,
    slug: r.pack.meta.slug || basename(r.dir),
    ingest: r.ingest,
    pack: r.pack,
    items,
    disabledItems,
    overrides: r.overrides,
    orphanedOverrides: r.orphanedOverrides,
  }
}
