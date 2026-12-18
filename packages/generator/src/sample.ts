import { resolve } from 'node:path'
import {
  type Ingest,
  ITEM_TYPES,
  type Item,
  type ItemType,
  loadPack,
  type PackJson,
} from '@afterparty/pack-schema'
import { runBatch } from './batch.ts'
import { slideImage } from './deck.ts'
import { GenerationCancelled } from './events.ts'
import type { ItemProblem } from './items.ts'
import { stepSchemas } from './pipeline.ts'
import { generatorSystem, reviewerSystem, slideParts } from './prompts/build.ts'
import { type PromptSources, readPromptSources } from './prompts/sources.ts'
import { addUsage, type Provider, type Usage, ZERO_USAGE } from './provider/types.ts'
import type { Plan } from './schemas.ts'

export type SampleOptions = {
  /** An existing, loadable pack (`content/packs/<slug>`); nothing in it is written. */
  packDir: string
  provider: Provider
  /** Items to keep (default 5). */
  count?: number
  /** Slides sent to the model in the one draft call (default 3). */
  maxSlides?: number
  signal?: AbortSignal
  sources?: PromptSources
}

export type SampleResult = {
  slides: number[]
  items: Item[]
  dropped: ItemProblem[]
  usage: Usage
  model: string
}

/** The concept plan an existing pack already carries (no plan call needed for a sample). */
export function planFromPack(pack: PackJson): Plan {
  const hints = pack.directorHints
  return {
    title: pack.meta.title,
    language: pack.meta.language === 'de' ? 'de' : 'en',
    concepts: pack.concepts,
    slides: pack.slides,
    deckSummary: hints.deckSummary,
    audienceGuess: hints.audienceGuess ?? '',
    suggestedArc: hints.suggestedArc,
    avoidModes: hints.avoidModes ?? [],
  }
}

/** The included slides with the most text (they give a model the most to work with), in order. */
export function pickSampleSlides(pack: PackJson, ingest: Ingest, max: number): number[] {
  const text = new Map(ingest.pages.map((p) => [p.index, p.text.trim().length]))
  return pack.slides
    .filter((s) => s.include && (text.get(s.index) ?? 0) > 0)
    .sort((a, b) => (text.get(b.index) ?? 0) - (text.get(a.index) ?? 0) || a.index - b.index)
    .slice(0, Math.max(0, max))
    .map((s) => s.index)
    .sort((a, b) => a - b)
}

/** About 3/5 multiple choice and the rest true/false: the two types every model can write. */
export function sampleTargets(count: number): Record<ItemType, number> {
  const targets = Object.fromEntries(ITEM_TYPES.map((t) => [t, 0])) as Record<ItemType, number>
  const n = Math.max(0, Math.floor(count))
  targets.mcq = Math.ceil(n * 0.6)
  targets.truefalse = n - targets.mcq
  return targets
}

/**
 * "Test on my deck" (T7.10): one draft call (plus one repair round) over a few slides of an
 * existing pack with the pack's own concepts, checked by the same validator as a full run.
 * No review, no cache, nothing written: the items are only shown.
 */
export async function sampleItems(opts: SampleOptions): Promise<SampleResult> {
  const packDir = resolve(opts.packDir)
  const { pack, ingest } = loadPack(packDir)
  const count = opts.count ?? 5
  const slides = pickSampleSlides(pack, ingest, opts.maxSlides ?? 3)
  if (slides.length === 0) throw new Error('the pack has no included slide with text')
  if (opts.signal?.aborted) throw new GenerationCancelled()
  const sources = opts.sources ?? readPromptSources()
  const provider = opts.provider
  const schemas = stepSchemas(provider.id === 'anthropic' ? 'anthropic' : 'openai')
  const pages = ingest.pages.filter((p) => slides.includes(p.index))
  const images = new Map(pages.map((p) => [p.index, slideImage(packDir, p)] as const))
  let usage = ZERO_USAGE
  try {
    const out = await runBatch({
      provider,
      generatorSystem: generatorSystem(sources),
      reviewerSystem: reviewerSystem(sources),
      schemas: { draft: schemas.draft, review: schemas.review },
      ingest,
      pack,
      plan: planFromPack(pack),
      slides,
      slideParts: slideParts(pages, images),
      targets: sampleTargets(count),
      maxRepairs: 1,
      review: false,
      signal: opts.signal,
      onUsage: (u) => {
        usage = addUsage(usage, u)
      },
      onStep: () => {},
    })
    return {
      slides,
      items: out.items.slice(0, count),
      dropped: out.dropped,
      usage,
      model: provider.model,
    }
  } catch (e) {
    if (opts.signal?.aborted) throw new GenerationCancelled()
    throw e
  }
}
