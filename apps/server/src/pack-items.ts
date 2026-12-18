import { randomInt } from 'node:crypto'
import { renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { plan } from '@afterparty/engine'
import {
  ITEM_TYPES,
  type Item,
  itemSchema,
  type Overrides,
  overridesSchema,
  PackLoadError,
  type PackRuntime,
  SCHEMA_VERSION,
} from '@afterparty/pack-schema'
import { directorModes, implementedModeIds } from '@afterparty/registry/server'
import { z } from 'zod'
import { sessionSetupSchema } from './game/messages.ts'
import { HttpError, type Route, readJsonBody, requireStudio, sendJson } from './http-util.ts'
import type { PackStore } from './packs.ts'

/** Text fields the presenter may edit (T1.11); everything else stays as the AI wrote it. */
export const EDITABLE_TEXT_FIELDS = [
  'prompt',
  'statement',
  'explanation',
  'reason',
  'truth',
  'answer',
  'word',
  'hint',
  'leftLabel',
  'rightLabel',
  'discussionPrompt',
] as const

const slugSchema = z.string().regex(/^[a-z0-9-]{1,40}$/)

export const overrideBodySchema = z.strictObject({
  itemId: z.string().regex(/^[a-z]+-\d{3}$/),
  status: z.enum(['active', 'disabled']).optional(),
  /** Replaces the item's text edits; `null` or `{}` removes them. */
  patch: z
    .strictObject(
      Object.fromEntries(
        EDITABLE_TEXT_FIELDS.map((f) => [f, z.string().trim().min(1).max(300).optional()]),
      ) as Record<(typeof EDITABLE_TEXT_FIELDS)[number], z.ZodOptional<z.ZodString>>,
    )
    .nullable()
    .optional(),
})

export const planPreviewBodySchema = z.strictObject({
  packSlug: slugSchema,
  setup: sessionSetupSchema.default({ kind: 'auto' }),
  playerCount: z.int().min(1).max(200).default(8),
  seed: z.int().min(0).max(0xffffffff).optional(),
})

export type ReviewItem = {
  item: Item
  disabled: boolean
  /** The presenter's text edits (empty when the item is as generated). */
  patch: Record<string, unknown>
}

/** Every item of a pack (active and disabled) with the override flags, grouped order by type. */
export function reviewItems(pack: PackRuntime): ReviewItem[] {
  const disabled = new Set(pack.disabledItems.map((i) => i.id))
  const all = [...pack.items, ...pack.disabledItems]
  const rank = (i: Item) => ITEM_TYPES.indexOf(i.type)
  return all
    .map((item) => ({
      item,
      disabled: disabled.has(item.id),
      patch: pack.overrides?.items[item.id]?.patch ?? {},
    }))
    .sort((a, b) => rank(a.item) - rank(b.item) || a.item.id.localeCompare(b.item.id))
}

export type OverrideChange = z.infer<typeof overrideBodySchema>

/**
 * Overrides document after one change. Keeps manual items and other items' overrides; an entry
 * with neither status nor patch is dropped. Pure.
 */
export function applyOverrideChange(
  current: Overrides | null,
  change: OverrideChange,
  now: string,
): Overrides {
  const items = { ...(current?.items ?? {}) }
  const prev = items[change.itemId]
  const status = change.status !== undefined ? change.status : prev?.status
  const patchIn = change.patch === undefined ? prev?.patch : (change.patch ?? undefined)
  const patch = patchIn && Object.keys(patchIn).length > 0 ? patchIn : undefined
  if ((status === undefined || status === 'active') && !patch) {
    delete items[change.itemId]
  } else {
    items[change.itemId] = {
      ...(status ? { status } : {}),
      ...(patch ? { patch } : {}),
      editedAt: now,
    }
  }
  return { schemaVersion: SCHEMA_VERSION, items, manualItems: current?.manualItems ?? [] }
}

function itemsView(slug: string, pack: PackRuntime) {
  const used = new Set<number>()
  const rows = reviewItems(pack)
  for (const r of rows) for (const s of r.item.slideRefs) used.add(s)
  return {
    slug,
    items: rows,
    concepts: pack.pack.concepts.map((c) => ({ id: c.id, name: c.name })),
    slides: pack.ingest.pages
      .filter((p) => used.has(p.index))
      .map((p) => ({ index: p.index, image: p.imageSmall.split('/').pop() ?? '' })),
  }
}

export type PackItemRoutesOptions = { packs: PackStore; studioPassword: string | undefined }

/** Studio routes for item review and the plan preview (T1.11). */
export function packItemRoutes({ packs, studioPassword }: PackItemRoutesOptions): Route[] {
  const load = (rawSlug: string): PackRuntime => {
    const slug = slugSchema.safeParse(rawSlug)
    if (!slug.success) throw new HttpError(400, 'invalid pack slug')
    try {
      const pack = packs.get(slug.data)
      if (!pack) throw new HttpError(404, 'pack not found')
      return pack
    } catch (e) {
      if (e instanceof PackLoadError)
        throw new HttpError(422, `pack is invalid: ${e.issues.length} error(s)`)
      throw e
    }
  }

  return [
    {
      method: 'GET',
      pattern: /^\/api\/packs\/([^/]+)\/items$/,
      handler: (req, res, [slug = '']) => {
        requireStudio(req, studioPassword)
        sendJson(res, 200, itemsView(slug, load(slug)))
      },
    },
    {
      method: 'POST',
      pattern: /^\/api\/packs\/([^/]+)\/overrides$/,
      handler: async (req, res, [slug = '']) => {
        requireStudio(req, studioPassword)
        const body = overrideBodySchema.safeParse(await readJsonBody(req))
        if (!body.success) throw new HttpError(400, 'invalid body')
        const pack = load(slug)
        const base = [...pack.items, ...pack.disabledItems].find((i) => i.id === body.data.itemId)
        if (!base) throw new HttpError(404, 'item not found')
        const dir = packs.dirOf(slug)
        if (!dir) throw new HttpError(404, 'pack not found')

        const next = applyOverrideChange(pack.overrides, body.data, new Date().toISOString())
        const doc = overridesSchema.parse(next)
        // The patch is merged over the generated item; refuse an edit that breaks its schema.
        const edited = next.items[base.id]?.patch
        if (edited && !itemSchema.safeParse({ ...base, ...edited }).success) {
          throw new HttpError(400, 'the edit does not fit the item (length or format)')
        }
        const file = join(dir, 'overrides.json')
        const tmp = `${file}.${process.pid}.tmp`
        writeFileSync(tmp, `${JSON.stringify(doc, null, 2)}\n`)
        renameSync(tmp, file)
        sendJson(res, 200, itemsView(slug, load(slug)))
      },
    },
    {
      method: 'POST',
      pattern: /^\/api\/plan-preview$/,
      handler: async (req, res) => {
        requireStudio(req, studioPassword)
        const body = planPreviewBodySchema.safeParse(await readJsonBody(req))
        if (!body.success) throw new HttpError(400, 'invalid body')
        const { packSlug, setup, playerCount } = body.data
        const pack = load(packSlug)
        const seed = body.data.seed ?? randomInt(0, 2 ** 32 - 1)
        const { rounds, warnings } = plan({
          pack,
          modes: directorModes,
          playerCount,
          setup,
          seed,
          implementedModes: implementedModeIds,
        })
        sendJson(res, 200, {
          seed,
          rounds: rounds.map((r) => ({
            modeId: r.modeId,
            slot: r.slot,
            itemIds: r.itemIds,
            estimatedSeconds: r.estimatedSeconds,
            teams: r.teams,
            reason: r.reason,
          })),
          warnings,
        })
      },
    },
  ]
}
