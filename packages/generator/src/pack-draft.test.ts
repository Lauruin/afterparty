import type { Item } from '@afterparty/pack-schema'
import { describe, expect, it } from 'vitest'
import { MCQ, makeIngest, PLAN } from '../test/fixture.ts'
import { finalizePack, normalizePlan, packFromPlan } from './pack-draft.ts'

const META = {
  provider: 'openai' as const,
  model: 'm',
  guideVersion: 1,
  createdAt: '2026-12-17T00:00:00.000Z',
}

describe('normalizePlan', () => {
  it('has one slide entry per page and removes unknown references', () => {
    const ingest = makeIngest()
    ;(ingest.pages[2] as { dupOf: number | null }).dupOf = 2
    const plan = normalizePlan(
      {
        ...PLAN,
        concepts: [{ ...(PLAN.concepts[0] as (typeof PLAN.concepts)[0]), slides: [2, 2, 9] }],
        slides: [
          { index: 2, kind: 'diagram', include: true, conceptIds: ['c-01', 'c-99'] },
          { index: 3, kind: 'text', include: true, conceptIds: [] },
          { index: 7, kind: 'text', include: true, conceptIds: [] },
        ],
      },
      ingest,
      null,
    )
    expect(plan.slides).toEqual([
      { index: 1, kind: 'other', include: true, conceptIds: [] },
      { index: 2, kind: 'diagram', include: true, conceptIds: ['c-01'] },
      { index: 3, kind: 'text', include: false, conceptIds: [] }, // duplicate
    ])
    expect(plan.concepts[0]?.slides).toEqual([2])
  })

  it('excludes slides outside the selection', () => {
    const plan = normalizePlan(PLAN, makeIngest(), new Set([3]))
    expect(plan.slides.map((s) => s.include)).toEqual([false, false, true])
  })
})

describe('packFromPlan and finalizePack', () => {
  const pack = packFromPlan(PLAN, makeIngest(), 'gears', {
    ...META,
    instructions: 'hi',
    slides: [2, 3],
  })

  it('records the generator meta', () => {
    expect(pack.meta.generator).toEqual({
      by: 'api',
      model: 'm',
      guideVersion: 1,
      provider: 'openai',
      instructions: 'hi',
      slides: [2, 3],
    })
    expect(pack.meta.pdfSha256).toBe(makeIngest().pdfSha256)
  })

  it('prunes unused concepts and pads the arc with playable modes first', () => {
    const items = Array.from({ length: 4 }, (_, i) => ({
      ...MCQ,
      id: `mcq-00${i + 1}`,
      origin: 'ai',
    })) as Item[]
    const out = finalizePack(
      {
        ...pack,
        directorHints: {
          ...pack.directorHints,
          avoidModes: [{ modeId: 'fork-in-the-road', reason: 'no' }],
        },
      },
      items,
    )
    expect(out.concepts.map((c) => c.id)).toEqual(['c-01'])
    expect(out.slides.flatMap((s) => s.conceptIds)).toEqual(['c-01'])
    const arc = out.directorHints.suggestedArc.map((a) => a.modeId)
    expect(arc[0]).toBe('pop-quiz')
    expect(arc).toHaveLength(3)
    expect(arc.indexOf('fork-in-the-road')).toBe(-1)
  })
})
