import type { Ingest, Item, ItemType, PackJson } from '@afterparty/pack-schema'
import { type Answer, ask, type StepSchema } from './ask.ts'
import type { CachedBatch } from './cache.ts'
import type { GenerateStep } from './events.ts'
import { checkItems, IdCounter, type ItemProblem, toItem } from './items.ts'
import {
  draftMessage,
  findingProblems,
  invalidAnswerNote,
  repairMessage,
  reviewMessage,
} from './prompts/build.ts'
import type { ContentPart, Provider, Usage } from './provider/types.ts'
import type { Finding, Plan, Review } from './schemas.ts'

export type ItemsEnvelope = { items: unknown[] }

/** Everything one batch needs; built by the pipeline. */
export type BatchJob = {
  provider: Provider
  generatorSystem: string
  reviewerSystem: string
  schemas: { draft: StepSchema<ItemsEnvelope>; review: StepSchema<Review> }
  ingest: Ingest
  pack: PackJson
  plan: Plan
  slides: number[]
  slideParts: ContentPart[]
  targets: Record<ItemType, number>
  instructions?: string
  maxRepairs: number
  review: boolean
  signal?: AbortSignal
  onUsage: (u: Usage) => void
  onStep: (step: GenerateStep) => void
}

/** Asks once, then up to `retries` more times with a note about the unusable answer. */
async function askRetrying<T>(
  job: BatchJob,
  system: string,
  schema: StepSchema<T>,
  build: () => ContentPart[],
  retries: number,
): Promise<Answer<T>> {
  let error: string | null = null
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (error !== null) job.onStep('repair')
    const parts: ContentPart[] = error === null ? build() : [...build(), invalidAnswerNote(error)]
    const answer: Answer<T> = await ask(
      job.provider,
      { system, user: parts, signal: job.signal },
      schema,
      job.onUsage,
    )
    if (answer.ok) return answer
    error = answer.error
  }
  return { ok: false, error: error ?? 'no answer' }
}

/** Converts raw model items and runs the checks; ids come from the batch's counter. */
function convertAndCheck(raw: readonly unknown[], job: BatchJob, ids: IdCounter) {
  const converted: Item[] = []
  const invalid: ItemProblem[] = []
  for (const r of raw) {
    const c = toItem(r, ids)
    if (c.ok) converted.push(c.item)
    else invalid.push({ item: c.raw, problems: c.problems })
  }
  const checked = checkItems(converted, {
    ingest: job.ingest,
    pack: job.pack,
    selected: new Set(job.slides),
  })
  return { valid: checked.valid, invalid: [...invalid, ...checked.invalid] }
}

/**
 * The repair loop (D77): broken items go back with their problems, at most `maxRepairs`
 * rounds; what is still broken afterwards is dropped.
 */
async function repairLoop(
  job: BatchJob,
  ids: IdCounter,
  broken: ItemProblem[],
  source: 'checks' | 'review',
): Promise<{ valid: Item[]; dropped: ItemProblem[] }> {
  const valid: Item[] = []
  let pending = broken
  let from = source
  for (let round = 0; round < job.maxRepairs && pending.length > 0; round++) {
    job.onStep(from === 'review' ? 'fix' : 'repair')
    const current = pending
    const msg = repairMessage({ ...batchCtx(job), broken: current, source: from })
    const answer = await ask(
      job.provider,
      { system: job.generatorSystem, user: msg, signal: job.signal },
      job.schemas.draft,
      job.onUsage,
    )
    if (!answer.ok) continue
    const res = convertAndCheck(answer.value.items, job, ids)
    valid.push(...res.valid)
    pending = res.invalid
    from = 'checks'
  }
  return { valid, dropped: pending }
}

function batchCtx(job: BatchJob) {
  return {
    plan: job.plan,
    slides: job.slides,
    instructions: job.instructions,
    slideParts: job.slideParts,
  }
}

/** Draft → validate → repair → review → fix/drop for one batch of slides. */
export async function runBatch(job: BatchJob): Promise<Omit<CachedBatch, 'model'>> {
  const ids = new IdCounter()
  job.onStep('draft')
  const draft = await askRetrying(
    job,
    job.generatorSystem,
    job.schemas.draft,
    () => draftMessage({ ...batchCtx(job), targets: job.targets }),
    job.maxRepairs,
  )
  if (!draft.ok) {
    return { items: [], dropped: [{ item: null, problems: [draft.error] }], findings: [] }
  }
  const first = convertAndCheck(draft.value.items, job, ids)
  const repaired = await repairLoop(job, ids, first.invalid, 'checks')
  let items = [...first.valid, ...repaired.valid]
  const dropped = [...repaired.dropped]
  if (!job.review || items.length === 0) return { items, dropped, findings: [] }

  job.onStep('review')
  const review = await askRetrying(
    job,
    job.reviewerSystem,
    job.schemas.review,
    () => reviewMessage({ ...batchCtx(job), items }),
    job.maxRepairs,
  )
  // A review that never parses leaves the checked items as they are.
  if (!review.ok) return { items, dropped, findings: [] }

  const known = new Set(items.map((i) => i.id))
  const findings = review.value.findings.filter((f) => known.has(f.itemId))
  const byItem = new Map<string, Finding[]>()
  for (const f of findings) byItem.set(f.itemId, [...(byItem.get(f.itemId) ?? []), f])
  const action = (id: string) => {
    const acts = (byItem.get(id) ?? []).map((f) => f.action)
    return acts.includes('drop') ? 'drop' : acts.includes('fix') ? 'fix' : 'keep'
  }
  const toFix: ItemProblem[] = []
  for (const it of items) {
    const a = action(it.id)
    const problems = findingProblems(byItem.get(it.id) ?? [])
    if (a === 'drop') dropped.push({ item: it, problems })
    if (a === 'fix') toFix.push({ item: it, problems })
  }
  items = items.filter((it) => action(it.id) === 'keep')
  const fixed = await repairLoop(job, ids, toFix, 'review')
  return {
    items: [...items, ...fixed.valid],
    dropped: [...dropped, ...fixed.dropped],
    // Findings of fixed or dropped items are settled; "keep" findings stay for the presenter.
    findings: findings.filter((f) => action(f.itemId) === 'keep'),
  }
}
