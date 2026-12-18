import type { Ingest } from '@afterparty/pack-schema'

/** Longest `meta.generator.model` kept from an imported pack. */
export const MAX_MODEL_CHARS = 100

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

export type PackContext = {
  slug: string
  ingest: Pick<Ingest, 'sourceFile' | 'pdfSha256'>
  now: Date
  /** The current guide version, used when the file has no integer `guideVersion`. */
  guideVersion: number
}

/**
 * pack.json as the importer stores it: `meta.slug`, `sourceFile`, `pdfSha256` and `createdAt`
 * come from the deck and the clock, `meta.generator` becomes `{ by: 'import', model?,
 * guideVersion }`. Everything else is kept as sent (the validator judges it). Not an object:
 * returned unchanged, so the validator reports it.
 */
export function normalizePack(raw: unknown, ctx: PackContext): unknown {
  if (!isPlainObject(raw)) return raw
  const meta = isPlainObject(raw.meta) ? raw.meta : {}
  const sent = isPlainObject(meta.generator) ? meta.generator : {}
  const model = typeof sent.model === 'string' ? sent.model.trim().slice(0, MAX_MODEL_CHARS) : ''
  const guideVersion = Number.isInteger(sent.guideVersion) ? sent.guideVersion : ctx.guideVersion
  return {
    ...raw,
    meta: {
      ...meta,
      slug: ctx.slug,
      sourceFile: ctx.ingest.sourceFile,
      pdfSha256: ctx.ingest.pdfSha256,
      createdAt: ctx.now.toISOString(),
      generator: { by: 'import', ...(model ? { model } : {}), guideVersion },
    },
  }
}

/** An item array with `origin: 'ai'` added where it is missing; anything else unchanged. */
export function normalizeItems(raw: unknown): unknown {
  if (!Array.isArray(raw)) return raw
  return raw.map((it: unknown) =>
    isPlainObject(it) && !Object.hasOwn(it, 'origin') ? { ...it, origin: 'ai' } : it,
  )
}
