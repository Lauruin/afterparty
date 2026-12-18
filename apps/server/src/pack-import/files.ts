import { type Issue, ITEM_TYPES, type ItemType } from '@afterparty/pack-schema'

/** At most this many files per import (JSON body). */
export const MAX_IMPORT_FILES = 60
/** Largest single file (JSON text or zip entry). */
export const MAX_FILE_BYTES = 3 * 1024 * 1024
/** Deepest JSON nesting accepted (a pack needs about 7 levels). */
export const MAX_JSON_DEPTH = 16
/**
 * Most values (objects, arrays, scalars) in one file. A big item file has a few thousand; the cap
 * bounds what re-indenting the JSON for staging can blow up to.
 */
export const MAX_JSON_VALUES = 100_000
/** Keys that could reach an object prototype if some code ever merged imported JSON. */
const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype'])

/** What a sent file is, judged only by its name (never used as a file-system path). */
export type FileRole =
  | { kind: 'pack' }
  | { kind: 'items'; type: ItemType }
  /** Another `.json` name: maybe one combined `{ pack, items }` document. */
  | { kind: 'other-json' }
  | { kind: 'ignored' }

export type SentFile = { name: string; text: string }

/** Parsed content to stage: pack.json and one array per item type. */
export type ImportContent = { pack: unknown; items: Map<ItemType, unknown> }

export type Collected = {
  content: ImportContent
  /** Names (display form) of the files used, and of those left out. */
  accepted: string[]
  ignored: string[]
  /** Problems that stop the import before validation (bad JSON, duplicates, nothing usable). */
  errors: Issue[]
}

/** Most errors or warnings one response lists (the rest is summarised in a last entry). */
export const MAX_ISSUES = 300

/** The first `MAX_ISSUES` issues, plus one saying how many were left out. */
export function capIssues(issues: readonly Issue[]): Issue[] {
  if (issues.length <= MAX_ISSUES) return [...issues]
  const more = issues.length - MAX_ISSUES
  return [
    ...issues.slice(0, MAX_ISSUES),
    { code: 'more', message: `… and ${more} more; fix these first and import again` },
  ]
}

const ITEM_BY_LOWER = new Map(ITEM_TYPES.map((t) => [`${t.toLowerCase()}.json`, t]))

/** Path segments of a sent name: backslashes as slashes, no empty, `.` or `..` parts. */
function segments(name: string): string[] {
  return name
    .replace(/\\/g, '/')
    .split('/')
    .filter((s) => s !== '' && s !== '.' && s !== '..')
}

/** A sent name for display in the response: one line, no control characters, ≤ 200 chars. */
export function displayName(name: string): string {
  const clean = segments(name)
    .join('/')
    .replace(/[\p{Cc}\p{Cf}]+/gu, '?')
  return clean.length > 200 ? `…${clean.slice(-199)}` : clean || '?'
}

/**
 * The role of a file from its name: folder prefixes are dropped and the base name is matched
 * case-insensitively against `pack.json` and `<type>.json`. macOS resource forks (`._x.json`,
 * `__MACOSX/…`) and non-JSON names are ignored.
 */
export function classifyName(name: string): FileRole {
  const parts = segments(name)
  const base = (parts.at(-1) ?? '').toLowerCase()
  if (parts.some((p) => p.toLowerCase() === '__macosx') || base.startsWith('._')) {
    return { kind: 'ignored' }
  }
  if (base === 'pack.json') return { kind: 'pack' }
  const type = ITEM_BY_LOWER.get(base)
  if (type) return { kind: 'items', type }
  if (base === 'ingest.json' || base === 'overrides.json') return { kind: 'ignored' }
  if (base.endsWith('.json') && base.length > '.json'.length) return { kind: 'other-json' }
  return { kind: 'ignored' }
}

/** The `position N` / `line L column C` part of a JSON.parse error (never the text itself). */
function parseErrorWhere(e: unknown): string {
  const msg = e instanceof Error ? e.message : ''
  const lc = /line (\d+) column (\d+)/.exec(msg)
  if (lc) return ` at line ${lc[1]}, column ${lc[2]}`
  const pos = /position (\d+)/.exec(msg)
  return pos ? ` at position ${pos[1]}` : ''
}

export type Parsed = { ok: true; value: unknown } | { ok: false; issue: Issue }

/**
 * Walks parsed JSON without recursion: refuses nesting deeper than `MAX_JSON_DEPTH`, more than
 * `MAX_JSON_VALUES` values and the keys `__proto__`, `constructor` and `prototype` (no pack
 * field has those names).
 */
export function unsafeJson(value: unknown): string | null {
  const stack: [unknown, number][] = [[value, 1]]
  let values = 0
  while (stack.length > 0) {
    const [v, depth] = stack.pop() as [unknown, number]
    values++
    if (values > MAX_JSON_VALUES) return `more than ${MAX_JSON_VALUES} values`
    if (typeof v !== 'object' || v === null) continue
    if (depth > MAX_JSON_DEPTH) return `nested deeper than ${MAX_JSON_DEPTH} levels`
    if (Array.isArray(v)) {
      for (const x of v) stack.push([x, depth + 1])
      continue
    }
    for (const key of Object.keys(v)) {
      if (UNSAFE_KEYS.has(key)) return `the key "${key}" is not allowed`
      stack.push([(v as Record<string, unknown>)[key], depth + 1])
    }
  }
  return null
}

/** JSON.parse with a BOM tolerated, size and safety checks; issues name `file` (canonical). */
export function parseJsonFile(text: string, file: string): Parsed {
  if (text.length > MAX_FILE_BYTES) {
    return {
      ok: false,
      issue: { code: 'import-too-large', file, message: `${file}: file is larger than 3 MB` },
    }
  }
  let value: unknown
  try {
    value = JSON.parse(text.replace(/^\uFEFF/, ''))
  } catch (e) {
    return {
      ok: false,
      issue: {
        code: 'invalid-json',
        file,
        message: `${file}: invalid JSON${parseErrorWhere(e)}`,
      },
    }
  }
  const unsafe = unsafeJson(value)
  if (unsafe) {
    return { ok: false, issue: { code: 'unsafe-json', file, message: `${file}: ${unsafe}` } }
  }
  return { ok: true, value }
}

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

/** `{ pack, items: { <type>: [...] } }`: the single-file form (any name). */
function asCombined(v: unknown): { pack: unknown; items: Record<string, unknown> } | null {
  if (!isPlainObject(v) || !Object.hasOwn(v, 'pack') || !Object.hasOwn(v, 'items')) return null
  const items = v.items
  if (!isPlainObject(items)) return null
  return { pack: v.pack, items }
}

/**
 * Sorts sent files into pack.json, item arrays per type and one optional combined document.
 * Two files for the same role, a combined document next to separate files, or no usable file
 * at all are errors; unknown names (and unknown types inside a combined document) are ignored.
 */
export function collectFiles(files: readonly SentFile[]): Collected {
  const errors: Issue[] = []
  const accepted: string[] = []
  const ignored: string[] = []
  let pack: { from: string; value: unknown } | null = null
  const items = new Map<ItemType, { from: string; value: unknown }>()
  let combined: { from: string; pack: unknown; items: Record<string, unknown> } | null = null
  /** Why other `.json` files were left out; shown when nothing usable was sent. */
  const otherIssues: Issue[] = []

  const duplicate = (file: string, a: string, b: string) =>
    errors.push({
      code: 'import-duplicate',
      file,
      message: `${file}: sent twice ("${a}" and "${b}"); send each file once`,
    })

  for (const f of files) {
    const shown = displayName(f.name)
    const role = classifyName(f.name)
    if (role.kind === 'ignored') {
      ignored.push(shown)
      continue
    }
    const canonical =
      role.kind === 'pack' ? 'pack.json' : role.kind === 'items' ? `items/${role.type}.json` : shown
    const parsed = parseJsonFile(f.text, canonical)
    if (role.kind === 'other-json') {
      // Only a combined document is used; any other JSON (notes, a schema…) is left out.
      const c = parsed.ok ? asCombined(parsed.value) : null
      if (!c) {
        ignored.push(shown)
        otherIssues.push(
          parsed.ok
            ? {
                code: 'import-not-a-pack',
                file: shown,
                message: `${shown}: not a pack file (a combined file is { "pack": {...}, "items": { "<type>": [...] } })`,
              }
            : parsed.issue,
        )
        continue
      }
      if (combined) duplicate('combined JSON', combined.from, shown)
      else combined = { from: shown, ...c }
      accepted.push(shown)
      continue
    }
    accepted.push(shown)
    if (!parsed.ok) {
      errors.push(parsed.issue)
      continue
    }
    if (role.kind === 'pack') {
      if (pack) duplicate('pack.json', pack.from, shown)
      else pack = { from: shown, value: parsed.value }
    } else {
      const prev = items.get(role.type)
      if (prev) duplicate(canonical, prev.from, shown)
      else items.set(role.type, { from: shown, value: parsed.value })
    }
  }

  const content: ImportContent = { pack: pack?.value, items: new Map() }
  for (const [t, v] of items) content.items.set(t, v.value)

  if (combined) {
    if (pack || items.size > 0) {
      errors.push({
        code: 'import-conflict',
        message: `"${combined.from}" holds a whole pack: send it alone, or pack.json and items/<type>.json without it`,
      })
    } else {
      content.pack = combined.pack
      for (const [key, value] of Object.entries(combined.items)) {
        const type = ITEM_TYPES.find((t) => t === key)
        if (type) content.items.set(type, value)
        else ignored.push(`${combined.from}: items.${displayName(key)}`)
      }
    }
  }
  if (errors.length === 0 && content.pack === undefined && content.items.size === 0) {
    // A single answer file with a syntax error is the common case: say what is wrong with it.
    errors.push(...otherIssues.slice(0, MAX_ISSUES))
    errors.push({
      code: 'import-no-files',
      message: 'no pack files found: send pack.json and items/<type>.json (or a zip of them)',
    })
  }
  return { content, accepted, ignored, errors }
}
