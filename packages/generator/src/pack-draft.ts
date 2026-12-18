import { MODE_CATALOGUE } from '@afterparty/engine'
import {
  type Ingest,
  type Item,
  type PackJson,
  SCHEMA_VERSION,
  type SlideInfo,
} from '@afterparty/pack-schema'
import type { Plan } from './schemas.ts'

/** What pack.json records about an in-app run (pack-format.md §3, T7.12, T7.13). */
export type GeneratorMeta = {
  provider: 'anthropic' | 'openai'
  model: string
  guideVersion: number
  createdAt: string
  instructions?: string
  /** Selected slides; undefined = all. */
  slides?: number[]
}

/**
 * Makes a plan consistent with the deck without another model call: exactly one slide entry
 * per page, duplicates and context-only slides excluded, unknown slide and concept references
 * removed. Duplicate concept ids are left for the validator (they need the model to fix).
 */
export function normalizePlan(
  plan: Plan,
  ingest: Ingest,
  selection: ReadonlySet<number> | null,
): Plan {
  const pages = new Set(ingest.pages.map((p) => p.index))
  const conceptIds = new Set(plan.concepts.map((c) => c.id))
  const byIndex = new Map<number, SlideInfo>()
  for (const s of plan.slides) if (!byIndex.has(s.index)) byIndex.set(s.index, s)
  const slides: SlideInfo[] = ingest.pages.map((page) => {
    const s = byIndex.get(page.index)
    const allowed = page.dupOf === null && (selection === null || selection.has(page.index))
    const out: SlideInfo = {
      index: page.index,
      kind: s?.kind ?? 'other',
      include: allowed && (s?.include ?? true),
      conceptIds: [...new Set(s?.conceptIds ?? [])].filter((c) => conceptIds.has(c)),
    }
    if (s?.title) out.title = s.title
    return out
  })
  const concepts = plan.concepts.map((c) => ({
    ...c,
    slides: [...new Set(c.slides)].filter((i) => pages.has(i)).sort((a, b) => a - b),
  }))
  return { ...plan, concepts, slides }
}

/** pack.json content for a (normalized) plan; items are validated against it. */
export function packFromPlan(
  plan: Plan,
  ingest: Ingest,
  slug: string,
  meta: GeneratorMeta,
): PackJson {
  const generator: PackJson['meta']['generator'] = {
    by: 'api',
    model: meta.model,
    guideVersion: meta.guideVersion,
    provider: meta.provider,
  }
  if (meta.instructions) generator.instructions = meta.instructions
  if (meta.slides) generator.slides = meta.slides
  return {
    schemaVersion: SCHEMA_VERSION,
    meta: {
      slug,
      title: plan.title,
      language: plan.language,
      sourceFile: ingest.sourceFile,
      pdfSha256: ingest.pdfSha256,
      createdAt: meta.createdAt,
      generator,
    },
    concepts: plan.concepts,
    slides: plan.slides,
    directorHints: {
      deckSummary: plan.deckSummary,
      audienceGuess: plan.audienceGuess,
      suggestedArc: plan.suggestedArc,
      avoidModes: plan.avoidModes,
    },
  }
}

/** Modes that have enough items in `items` to be played (catalogue minimum). */
function playableModes(items: readonly Item[]): Set<string> {
  const count = new Map<string, number>()
  for (const it of items) count.set(it.type, (count.get(it.type) ?? 0) + 1)
  return new Set(
    MODE_CATALOGUE.filter(
      (m) => m.itemTypes.reduce((s, t) => s + (count.get(t) ?? 0), 0) >= m.minItems,
    ).map((m) => m.id),
  )
}

const ARC_MIN = 3
const ARC_MAX = 8

/**
 * Final pack.json: concepts no item uses are removed (the validator rejects them), and the
 * suggested arc keeps only playable modes, padded from the catalogue to the schema minimum.
 */
export function finalizePack(pack: PackJson, items: readonly Item[]): PackJson {
  const used = new Set(items.flatMap((i) => i.conceptIds))
  const concepts = pack.concepts.filter((c) => used.has(c.id))
  const slides = pack.slides.map((s) => ({
    ...s,
    conceptIds: s.conceptIds.filter((c) => used.has(c)),
  }))
  const playable = playableModes(items)
  const arc = pack.directorHints.suggestedArc
    .filter(
      (a, i, all) => playable.has(a.modeId) && all.findIndex((b) => b.modeId === a.modeId) === i,
    )
    .slice(0, ARC_MAX)
  const avoided = new Set((pack.directorHints.avoidModes ?? []).map((a) => a.modeId))
  const rank = (id: string) => (playable.has(id) ? 0 : 2) + (avoided.has(id) ? 1 : 0)
  const padding = [...MODE_CATALOGUE].sort((a, b) => rank(a.id) - rank(b.id))
  for (const m of padding) {
    if (arc.length >= ARC_MIN) break
    if (arc.some((a) => a.modeId === m.id)) continue
    arc.push({
      modeId: m.id,
      reason: playable.has(m.id) ? 'Enough items for this mode' : 'Filler (few items)',
    })
  }
  const inArc = new Set(arc.map((a) => a.modeId))
  const avoid = (pack.directorHints.avoidModes ?? []).filter((a) => !inArc.has(a.modeId))
  return {
    ...pack,
    concepts,
    slides,
    directorHints: { ...pack.directorHints, suggestedArc: arc, avoidModes: avoid },
  }
}
