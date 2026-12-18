import { basename, resolve } from 'node:path'
import {
  type Ingest,
  type Item,
  type ItemType,
  minimumQuotas,
  type PackJson,
  type ValidationResult,
  validatePack,
  validatePackContent,
} from '@afterparty/pack-schema'
import { ask, type StepSchema } from './ask.ts'
import { type ItemsEnvelope, runBatch } from './batch.ts'
import { batchTargets, makeBatches } from './batches.ts'
import {
  type CachedBatch,
  cacheDir,
  cachedBatchSchema,
  cachedPlanSchema,
  cacheKey,
  fileCache,
  noCache,
  type StepCache,
  sha256,
} from './cache.ts'
import { GeneratorInputError, readIngest, slideImage } from './deck.ts'
import {
  type GenerateStep,
  GenerationCancelled,
  GenerationFailed,
  type ProgressEvent,
} from './events.ts'
import { balanceMcq } from './finalize-items.ts'
import { IdCounter, type ItemProblem } from './items.ts'
import { finalizePack, type GeneratorMeta, normalizePlan, packFromPlan } from './pack-draft.ts'
import {
  generatorSystem,
  invalidAnswerNote,
  planMessage,
  reviewerSystem,
  slideParts,
} from './prompts/build.ts'
import { guideVersion, type PromptSources, readPromptSources } from './prompts/sources.ts'
import { ProviderError } from './provider/http.ts'
import { type SchemaDialect, toModelSchema } from './provider/json-schema.ts'
import {
  addUsage,
  type ContentPart,
  type Provider,
  type Usage,
  ZERO_USAGE,
} from './provider/types.ts'
import { reviewMarkdown } from './review-md.ts'
import {
  draftEnvelopeSchema,
  draftSchema,
  type Finding,
  type Plan,
  planSchema,
  type Review,
  reviewSchema,
} from './schemas.ts'
import { writePackFiles } from './write.ts'

export type GenerateOptions = {
  /** `content/packs/<slug>` with ingest.json and slides (from `pnpm ingest`). */
  packDir: string
  provider: Provider
  /** Base URL of an OpenAI-compatible server, so two servers with one model name do not share a cache. */
  endpoint?: string
  /** Presenter instructions (T7.12). */
  instructions?: string
  /** Slides that generate items (T7.13); the others are context only. Empty/undefined = all. */
  slides?: readonly number[]
  /** Slides per draft call (default 4). */
  batchSize?: number
  /** Repair rounds after a failed answer or check (default 2). */
  maxRepairs?: number
  /** Independent review call per batch (default true). */
  review?: boolean
  /** Reuse finished steps of an identical earlier run (default true). */
  cache?: boolean
  signal?: AbortSignal
  onProgress?: (event: ProgressEvent) => void
  /** Injected in tests. */
  now?: () => Date
  sources?: PromptSources
}

export type GenerateResult = {
  pack: PackJson
  items: Item[]
  dropped: ItemProblem[]
  /** Open (minor) review findings with final item ids. */
  findings: Finding[]
  usage: Usage
  validation: ValidationResult
  cacheDir: string | null
}

const SLUG = /^[a-z0-9-]{1,40}$/

/** Selected slides as a sorted set within the deck, or null for "all". */
export function normalizeSelection(
  slides: readonly number[] | undefined,
  ingest: Ingest,
): number[] | null {
  if (!slides || slides.length === 0) return null
  const pages = new Set(ingest.pages.map((p) => p.index))
  const bad = slides.filter((s) => !pages.has(s))
  if (bad.length > 0) {
    throw new GeneratorInputError(
      `slides ${bad.join(', ')} are not in the deck (1-${ingest.pageCount})`,
    )
  }
  return [...new Set(slides)].sort((a, b) => a - b)
}

/** JSON + Zod schemas of the three model steps for one API dialect. */
export function stepSchemas(dialect: SchemaDialect) {
  const plan: StepSchema<Plan> = {
    name: 'concept_plan',
    json: toModelSchema(planSchema, dialect),
    check: planSchema,
  }
  const draft: StepSchema<ItemsEnvelope> = {
    name: 'quiz_items',
    json: toModelSchema(draftSchema, dialect),
    check: draftEnvelopeSchema,
  }
  const review: StepSchema<Review> = {
    name: 'review_findings',
    json: toModelSchema(reviewSchema, dialect),
    check: reviewSchema,
  }
  return { plan, draft, review }
}

/** Plan issues the model has to fix (everything except "concept unused": no items exist yet). */
function planIssues(pack: PackJson, ingest: Ingest): string[] {
  const issues = validatePackContent({ ingest, pack, items: [] })
    .errors.filter((e) => e.code !== 'concept-unused')
    .map((e) => e.message)
  if (!pack.slides.some((s) => s.include)) issues.push('no slide has "include": true')
  return issues
}

/**
 * The deterministic generation harness (D77): concept plan → per batch draft, validate,
 * repair, review → pack.json + items/*.json. Finished steps are cached for a resume.
 */
export async function generatePack(opts: GenerateOptions): Promise<GenerateResult> {
  const packDir = resolve(opts.packDir)
  const slug = basename(packDir)
  if (!SLUG.test(slug)) throw new GeneratorInputError(`pack folder "${slug}" is not a valid slug`)
  const ingest = readIngest(packDir)
  const selection = normalizeSelection(opts.slides, ingest)
  const selectionSet = selection ? new Set(selection) : null
  const sources = opts.sources ?? readPromptSources()
  const genSystem = generatorSystem(sources)
  const revSystem = reviewerSystem(sources)
  const provider = opts.provider
  const schemas = stepSchemas(provider.id === 'anthropic' ? 'anthropic' : 'openai')
  const maxRepairs = opts.maxRepairs ?? 2
  const batchSize = opts.batchSize ?? 4
  const review = opts.review ?? true
  const instructions = opts.instructions?.trim() || undefined
  const signal = opts.signal

  const key = cacheKey({
    pdfSha256: ingest.pdfSha256,
    provider: provider.id,
    model: provider.model,
    endpoint: opts.endpoint,
    instructions,
    slides: selection,
    batchSize,
    maxRepairs,
    review,
    promptHash: sha256(`${genSystem}\n${revSystem}`),
  })
  const dir = opts.cache === false ? null : cacheDir(packDir, key)
  const cache: StepCache = dir ? fileCache(dir) : noCache

  let usage: Usage = ZERO_USAGE
  const onUsage = (u: Usage) => {
    usage = addUsage(usage, u)
  }
  const emit = (e: ProgressEvent) => opts.onProgress?.(e)
  const checkCancel = () => {
    if (signal?.aborted) throw new GenerationCancelled()
  }

  try {
    // ---- Step 1: concept plan
    checkCancel()
    const meta: GeneratorMeta = {
      provider: provider.id,
      model: provider.model,
      guideVersion: guideVersion(sources.guide),
      createdAt: (opts.now?.() ?? new Date()).toISOString(),
      ...(instructions ? { instructions } : {}),
      ...(selection ? { slides: selection } : {}),
    }
    let plan = cache.read('plan', cachedPlanSchema)?.plan ?? null
    if (!plan) {
      const stepEvent = (step: GenerateStep) =>
        emit({ type: 'step', step, batch: 0, batches: 0, slides: [], usage })
      let error: string | null = null
      for (let attempt = 0; attempt <= maxRepairs && !plan; attempt++) {
        checkCancel()
        stepEvent(attempt === 0 ? 'plan' : 'repair')
        const parts: ContentPart[] = planMessage(ingest, { instructions, selection })
        if (error !== null) parts.push(invalidAnswerNote(error))
        const answer = await ask(
          provider,
          { system: genSystem, user: parts, signal },
          schemas.plan,
          onUsage,
        )
        if (!answer.ok) {
          error = answer.error
          continue
        }
        const normalized = normalizePlan(answer.value, ingest, selectionSet)
        const issues = planIssues(packFromPlan(normalized, ingest, slug, meta), ingest)
        if (issues.length > 0) {
          error = `the plan has errors: ${issues.slice(0, 10).join('; ')}`
          continue
        }
        plan = normalized
        cache.write('plan', { plan, model: answer.model })
      }
      if (!plan) throw new GenerationFailed('plan', `The concept plan failed: ${error}`)
    }
    const pack = packFromPlan(plan, ingest, slug, meta)

    // ---- Steps 2 to 4 per batch
    const draftSlides = pack.slides.filter((s) => s.include).map((s) => s.index)
    const batches = makeBatches(draftSlides, batchSize)
    const targets = batchTargets(minimumQuotas(pack), batches)
    const pages = new Map(ingest.pages.map((p) => [p.index, p]))
    const results: CachedBatch[] = []
    for (const [b, slides] of batches.entries()) {
      checkCancel()
      const n = b + 1
      const name = `batch-${String(n).padStart(3, '0')}`
      const cached = cache.read(name, cachedBatchSchema)
      let result: CachedBatch
      if (cached) {
        result = cached
      } else {
        const batchPages = slides.flatMap((s) => pages.get(s) ?? [])
        const images = new Map(batchPages.map((p) => [p.index, slideImage(packDir, p)] as const))
        const out = await runBatch({
          provider,
          generatorSystem: genSystem,
          reviewerSystem: revSystem,
          schemas: { draft: schemas.draft, review: schemas.review },
          ingest,
          pack,
          plan,
          slides,
          slideParts: slideParts(batchPages, images),
          targets: targets[b] as Record<ItemType, number>,
          instructions,
          maxRepairs,
          review,
          signal,
          onUsage,
          onStep: (step) =>
            emit({ type: 'step', step, batch: n, batches: batches.length, slides, usage }),
        })
        result = { ...out, model: provider.model }
        cache.write(name, result)
      }
      results.push(result)
      emit({
        type: 'batch',
        batch: n,
        batches: batches.length,
        slides,
        kept: result.items.length,
        dropped: result.dropped.length,
        cached: cached !== null,
        usage,
      })
    }

    // ---- Step 5: final ids, answer balance, pack.json, files
    checkCancel()
    emit({ type: 'step', step: 'write', batch: 0, batches: batches.length, slides: [], usage })
    const ids = new IdCounter()
    const items: Item[] = []
    const findings: Finding[] = []
    for (const r of results) {
      const map = new Map<string, string>()
      for (const it of r.items) {
        const id = ids.take(it.type)
        map.set(it.id, id)
        items.push({ ...it, id } as Item)
      }
      for (const f of r.findings) {
        const id = map.get(f.itemId)
        if (id) findings.push({ ...f, itemId: id })
      }
    }
    if (items.length === 0) {
      throw new GenerationFailed('write', 'No item passed the checks; nothing was written')
    }
    const finalItems = balanceMcq(items)
    const finalPack = finalizePack(pack, finalItems)
    const dropped = results.flatMap((r) => r.dropped)
    const pre = validatePackContent({ ingest, pack: finalPack, items: finalItems })
    const summary = {
      slug,
      date: meta.createdAt.slice(0, 10),
      provider: provider.id,
      model: provider.model,
      itemCount: finalItems.length,
      kept: findings,
      dropped,
      errors: pre.errors.map((e) => e.message),
      warnings: pre.warnings.map((w) => w.message),
    }
    writePackFiles(packDir, finalPack, finalItems, reviewMarkdown(summary))
    const validation = validatePack(packDir)
    emit({ type: 'done', items: finalItems.length, dropped: dropped.length, usage })
    return {
      pack: finalPack,
      items: finalItems,
      dropped,
      findings,
      usage,
      validation,
      cacheDir: dir,
    }
  } catch (e) {
    if (e instanceof ProviderError && e.code === 'aborted') throw new GenerationCancelled()
    if (signal?.aborted && !(e instanceof GenerationCancelled)) throw new GenerationCancelled()
    throw e
  }
}
