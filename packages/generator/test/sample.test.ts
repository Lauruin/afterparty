import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { loadPack } from '@afterparty/pack-schema'
import { describe, expect, it } from 'vitest'
import { GenerationCancelled } from '../src/events.ts'
import { generatePack } from '../src/pipeline.ts'
import { pickSampleSlides, planFromPack, sampleItems, sampleTargets } from '../src/sample.ts'
import { FakeProvider, slidesIn, userText } from './fake-provider.ts'
import { MCQ, makeIngest, makePackDir, PLAN, SOURCES, TF, TF_BAD_QUOTE } from './fixture.ts'

/** A loadable pack made by a full (fake) run, as "Test on my deck" expects. */
async function packDir() {
  const dir = makePackDir()
  await generatePack({
    packDir: dir,
    provider: new FakeProvider({
      concept_plan: PLAN,
      quiz_items: { items: [MCQ, TF] },
      review_findings: { findings: [] },
    }),
    sources: SOURCES,
    batchSize: 4,
  })
  return dir
}

describe('sampleTargets', () => {
  it('splits into multiple choice and true/false', () => {
    const t = sampleTargets(5)
    expect([t.mcq, t.truefalse]).toEqual([3, 2])
    expect(Object.values(t).reduce((a, b) => a + b, 0)).toBe(5)
    expect(sampleTargets(1)).toMatchObject({ mcq: 1, truefalse: 0 })
    expect(sampleTargets(0)).toMatchObject({ mcq: 0, truefalse: 0 })
  })
})

describe('pickSampleSlides / planFromPack', () => {
  it('takes included slides with the most text, in deck order', async () => {
    const dir = await packDir()
    const { pack, ingest } = loadPack(dir)
    expect(pickSampleSlides(pack, ingest, 3)).toEqual([2, 3]) // slide 1 is not included
    expect(pickSampleSlides(pack, ingest, 1)).toEqual([2]) // slide 2 has the longer text
    expect(pickSampleSlides(pack, ingest, 0)).toEqual([])
    const plan = planFromPack(pack)
    expect(plan.concepts.map((c) => c.id)).toEqual(['c-01', 'c-02'])
    expect(plan.language).toBe('en')
  })

  it('skips slides without text', async () => {
    const dir = await packDir()
    const { pack } = loadPack(dir)
    const ingest = makeIngest(['Title', '', 'Cadence\nabout 90 rpm'])
    expect(pickSampleSlides(pack, ingest, 3)).toEqual([3])
  })
})

describe('sampleItems', () => {
  it('drafts once over the picked slides, repairs, keeps at most `count` and writes nothing', async () => {
    const dir = await packDir()
    const before = readdirSync(join(dir, 'items')).map((f) => readFileSync(join(dir, 'items', f)))
    const provider = new FakeProvider().queue(
      'quiz_items',
      { items: [MCQ, TF_BAD_QUOTE, MCQ] },
      { items: [TF] },
    )
    const out = await sampleItems({ packDir: dir, provider, sources: SOURCES, count: 2 })
    expect(out.slides).toEqual([2, 3])
    expect(out.items).toHaveLength(2)
    expect(out.items.every((i) => i.origin === 'ai')).toBe(true)
    expect(provider.calls('quiz_items')).toHaveLength(2) // draft + one repair round
    expect(provider.calls('review_findings')).toHaveLength(0)
    const draft = provider.calls('quiz_items')[0]
    expect(draft && slidesIn(draft)).toEqual([2, 3])
    expect(draft && userText(draft)).toMatch(/mcq 2/)
    expect(out.usage.inputTokens).toBe(200)
    const after = readdirSync(join(dir, 'items')).map((f) => readFileSync(join(dir, 'items', f)))
    expect(after).toEqual(before)
  })

  it('throws GenerationCancelled when aborted', async () => {
    const dir = await packDir()
    const ctrl = new AbortController()
    ctrl.abort()
    await expect(
      sampleItems({
        packDir: dir,
        provider: new FakeProvider(),
        signal: ctrl.signal,
        sources: SOURCES,
      }),
    ).rejects.toBeInstanceOf(GenerationCancelled)
  })
})
