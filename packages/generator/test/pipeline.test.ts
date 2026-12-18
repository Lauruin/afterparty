import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { loadPack } from '@afterparty/pack-schema'
import { describe, expect, it } from 'vitest'
import { GenerationCancelled, GenerationFailed, type ProgressEvent } from '../src/events.ts'
import { generatePack } from '../src/pipeline.ts'
import type { CompletionRequest } from '../src/provider/types.ts'
import { FakeProvider, slidesIn, userText } from './fake-provider.ts'
import { MCQ, makePackDir, PLAN, SOURCES, TF, TF_BAD_QUOTE } from './fixture.ts'

/** Draft answer per slide in the request: slide 2 → an mcq, slide 3 → a truefalse. */
function draftBySlide(req: CompletionRequest) {
  const slides = slidesIn(req)
  return {
    items: [...(slides.includes(2) ? [MCQ] : []), ...(slides.includes(3) ? [TF] : [])],
  }
}

function fake() {
  return new FakeProvider({
    concept_plan: PLAN,
    quiz_items: draftBySlide,
    review_findings: { findings: [] },
  })
}

const NOW = () => new Date('2026-12-17T12:00:00.000Z')

function run(provider: FakeProvider, packDir: string, extra: object = {}) {
  return generatePack({ packDir, provider, sources: SOURCES, now: NOW, batchSize: 1, ...extra })
}

describe('generatePack', () => {
  it('writes a valid pack on the happy path and leaves overrides.json alone', async () => {
    const dir = makePackDir()
    const overrides = '{"schemaVersion":1,"items":{},"manualItems":[]}\n'
    writeFileSync(join(dir, 'overrides.json'), overrides)
    mkdirSync(join(dir, 'items'))
    writeFileSync(join(dir, 'items', 'bluff.json'), '[]') // from an earlier run: removed
    const provider = fake()
    const events: ProgressEvent[] = []
    const result = await run(provider, dir, { onProgress: (e: ProgressEvent) => events.push(e) })

    expect(result.items.map((i) => i.id)).toEqual(['mcq-001', 'tf-001'])
    expect(result.items.every((i) => i.origin === 'ai')).toBe(true)
    expect(result.validation.errors).toEqual([])
    expect(readFileSync(join(dir, 'overrides.json'), 'utf8')).toBe(overrides)
    expect(readdirSync(join(dir, 'items')).sort()).toEqual(['mcq.json', 'truefalse.json'])
    expect(existsSync(join(dir, 'review.md'))).toBe(true)

    const pack = loadPack(dir)
    expect(pack.pack.meta.generator).toEqual({
      by: 'api',
      model: 'fake-model',
      guideVersion: 1,
      provider: 'anthropic',
    })
    expect(pack.pack.meta.createdAt).toBe('2026-12-17T12:00:00.000Z')
    expect(pack.pack.directorHints.suggestedArc.length).toBeGreaterThanOrEqual(3)

    // plan + 2 drafts + 2 reviews, 110 tokens each
    expect(provider.requests).toHaveLength(5)
    expect(result.usage).toEqual({ inputTokens: 500, outputTokens: 50, cacheReadTokens: 0 })
    expect(events.map((e) => (e.type === 'step' ? `${e.step}:${e.batch}` : e.type))).toEqual([
      'plan:0',
      'draft:1',
      'review:1',
      'batch',
      'draft:2',
      'review:2',
      'batch',
      'write:0',
      'done',
    ])
    // Images go along with the draft and review calls, one per slide of the batch.
    const draft = provider.calls('quiz_items')[0] as CompletionRequest
    expect(draft.user.filter((p) => p.type === 'image')).toHaveLength(1)
    expect(draft.schemaName).toBe('quiz_items')
  })

  it('repairs an answer that is not valid JSON', async () => {
    const dir = makePackDir()
    const provider = fake().queue('quiz_items', 'Sure! Here are your items: {oops')
    const result = await run(provider, dir)
    expect(result.items).toHaveLength(2)
    const drafts = provider.calls('quiz_items')
    expect(drafts).toHaveLength(3)
    expect(userText(drafts[1] as CompletionRequest)).toContain('not valid JSON')
  })

  it('sends validator errors back for repair and drops what stays broken', async () => {
    const dir = makePackDir()
    // Slide 2: mcq fine. Slide 3: bad quote, repaired once with a still bad quote, then again.
    const provider = fake().queue(
      'quiz_items',
      draftBySlide,
      { items: [TF_BAD_QUOTE] },
      { items: [TF_BAD_QUOTE] },
      { items: [TF_BAD_QUOTE] },
    )
    const result = await run(provider, dir)
    expect(result.items.map((i) => i.type)).toEqual(['mcq'])
    expect(result.dropped).toHaveLength(1)
    expect(result.dropped[0]?.problems.join(' ')).toContain('not found verbatim')
    const repairs = provider.calls('quiz_items').slice(2)
    expect(repairs).toHaveLength(2)
    expect(userText(repairs[0] as CompletionRequest)).toContain('failed the automatic checks')
    expect(userText(repairs[0] as CompletionRequest)).toContain('Cyclists pedal at 120 rpm')
    expect(readFileSync(join(dir, 'review.md'), 'utf8')).toContain('Dropped items')
  })

  it('keeps an item that the repair fixes', async () => {
    const dir = makePackDir()
    const provider = fake().queue(
      'quiz_items',
      draftBySlide,
      { items: [TF_BAD_QUOTE] },
      { items: [TF] },
    )
    const result = await run(provider, dir)
    expect(result.items.map((i) => i.id)).toEqual(['mcq-001', 'tf-001'])
    expect(result.dropped).toEqual([])
  })

  it('drops an item the review rejects and fixes one it flags', async () => {
    const dir = makePackDir()
    const provider = fake()
      .queue('review_findings', {
        findings: [
          {
            itemId: 'mcq-001',
            severity: 'critical',
            problem: 'Two options are right',
            action: 'drop',
          },
        ],
      })
      .queue('review_findings', {
        findings: [
          { itemId: 'tf-001', severity: 'major', problem: 'Absolute wording', action: 'fix' },
        ],
      })
    // Batch 1 draft, batch 2 draft, then the fix call of batch 2.
    provider.queue('quiz_items', draftBySlide, draftBySlide, {
      items: [{ ...TF, isTrue: false, statement: 'Cyclists pedal at about 50 rpm.' }],
    })
    const result = await run(provider, dir)
    expect(result.items.map((i) => i.type)).toEqual(['truefalse'])
    expect(result.items[0]).toMatchObject({
      id: 'tf-001',
      statement: 'Cyclists pedal at about 50 rpm.',
    })
    expect(result.dropped.map((d) => d.problems.join())).toEqual([
      '[critical] Two options are right',
    ])
    const fix = provider.calls('quiz_items')[2] as CompletionRequest
    expect(userText(fix)).toContain('An independent reviewer found problems')
    expect(userText(fix)).toContain('[major] Absolute wording')
    // Concept c-01 lost its only item and is pruned so the pack stays valid.
    expect(result.pack.concepts.map((c) => c.id)).toEqual(['c-02'])
    expect(result.validation.errors).toEqual([])
  })

  it('reports open minor findings with the final item ids', async () => {
    const dir = makePackDir()
    const provider = fake().queue(
      'review_findings',
      { findings: [] },
      {
        findings: [{ itemId: 'tf-001', severity: 'minor', problem: 'Wording', action: 'keep' }],
      },
    )
    const result = await run(provider, dir)
    expect(result.findings).toEqual([
      { itemId: 'tf-001', severity: 'minor', problem: 'Wording', action: 'keep' },
    ])
    expect(readFileSync(join(dir, 'review.md'), 'utf8')).toContain('[minor] tf-001: Wording')
  })

  it('cancels between steps and resumes from the cache', async () => {
    const dir = makePackDir()
    const controller = new AbortController()
    const first = fake()
    const promise = run(first, dir, {
      signal: controller.signal,
      onProgress: (e: ProgressEvent) => {
        if (e.type === 'batch' && e.batch === 1) controller.abort()
      },
    })
    await expect(promise).rejects.toBeInstanceOf(GenerationCancelled)
    expect(existsSync(join(dir, 'pack.json'))).toBe(false)

    const second = fake()
    const events: ProgressEvent[] = []
    const result = await run(second, dir, { onProgress: (e: ProgressEvent) => events.push(e) })
    expect(result.items).toHaveLength(2)
    // Plan and batch 1 come from the cache: only batch 2 is drafted and reviewed.
    expect(second.calls('concept_plan')).toHaveLength(0)
    expect(second.requests).toHaveLength(2)
    expect(events.find((e) => e.type === 'batch' && e.batch === 1)).toMatchObject({ cached: true })
  })

  it('turns a provider abort into GenerationCancelled', async () => {
    const dir = makePackDir()
    const controller = new AbortController()
    const provider = fake()
    provider.queue('quiz_items', () => {
      controller.abort()
      throw new (class extends Error {})('aborted')
    })
    await expect(run(provider, dir, { signal: controller.signal })).rejects.toBeInstanceOf(
      GenerationCancelled,
    )
  })

  it('generates only for selected slides and keeps the others as context', async () => {
    const dir = makePackDir()
    const provider = fake()
    const result = await run(provider, dir, { slides: [3] })
    expect(result.items.map((i) => i.type)).toEqual(['truefalse'])
    expect(result.pack.meta.generator.slides).toEqual([3])
    expect(result.pack.slides.find((s) => s.index === 2)?.include).toBe(false)
    const plan = provider.calls('concept_plan')[0] as CompletionRequest
    expect(userText(plan)).toContain('items will be written only for slides 3')
    // The plan still sees every slide as context.
    expect(slidesIn(plan)).toEqual([1, 2, 3])
    expect(provider.calls('quiz_items').map(slidesIn)).toEqual([[3]])
  })

  it('rejects a selection outside the deck', async () => {
    await expect(run(fake(), makePackDir(), { slides: [9] })).rejects.toThrow(/not in the deck/)
  })

  it('passes presenter instructions to every step and records them', async () => {
    const dir = makePackDir()
    const provider = fake()
    const instructions = 'Audience: first-year students. No questions about names.'
    const result = await run(provider, dir, { instructions })
    expect(result.pack.meta.generator.instructions).toBe(instructions)
    for (const req of provider.requests) expect(userText(req)).toContain(instructions)
  })

  it('uses a new cache entry when the settings change', async () => {
    const dir = makePackDir()
    await run(fake(), dir)
    const again = fake()
    await run(again, dir, { instructions: 'Make it harder' })
    expect(again.calls('concept_plan')).toHaveLength(1)
  })

  it('repairs a plan that fails the checks', async () => {
    const dir = makePackDir()
    const dup = { ...PLAN, concepts: [PLAN.concepts[0], { ...PLAN.concepts[1], id: 'c-01' }] }
    const provider = fake().queue('concept_plan', dup)
    const result = await run(provider, dir)
    expect(provider.calls('concept_plan')).toHaveLength(2)
    expect(userText(provider.calls('concept_plan')[1] as CompletionRequest)).toContain(
      'concept ids are not unique',
    )
    expect(result.validation.errors).toEqual([])
  })

  it('fails with GenerationFailed when the plan never parses', async () => {
    const provider = new FakeProvider({ concept_plan: 'no json here' })
    await expect(run(provider, makePackDir())).rejects.toBeInstanceOf(GenerationFailed)
    expect(provider.requests).toHaveLength(3)
  })

  it('spreads the correct mcq answers over the option positions', async () => {
    const dir = makePackDir()
    const provider = fake().queue('quiz_items', { items: [MCQ, MCQ, MCQ, MCQ] })
    const result = await run(provider, dir)
    const mcqs = result.items.filter((i) => i.type === 'mcq')
    expect(mcqs.map((m) => m.correctIndex)).toEqual([0, 1, 2, 3])
    for (const m of mcqs) expect(m.options[m.correctIndex]).toBe('Chainring teeth / cog teeth')
  })
})
