import { describe, expect, it } from 'vitest'
import { MCQ, makeIngest, PLAN, TF, TF_BAD_QUOTE } from '../test/fixture.ts'
import { checkItems, IdCounter, toItem } from './items.ts'
import { packFromPlan } from './pack-draft.ts'

const ingest = makeIngest()
const pack = packFromPlan(PLAN, ingest, 'gears', {
  provider: 'anthropic',
  model: 'm',
  guideVersion: 1,
  createdAt: '2026-12-17T00:00:00.000Z',
})

describe('toItem', () => {
  it('adds ids per type and origin "ai"', () => {
    const ids = new IdCounter()
    const a = toItem(MCQ, ids)
    const b = toItem(MCQ, ids)
    const c = toItem(TF, ids)
    expect([a, b, c].map((x) => (x.ok ? x.item.id : null))).toEqual([
      'mcq-001',
      'mcq-002',
      'tf-001',
    ])
    expect(a.ok && a.item.origin).toBe('ai')
  })

  it('accepts an echoed id and origin from a repair answer and replaces them', () => {
    const r = toItem({ ...MCQ, id: 'mcq-042', origin: 'manual' }, new IdCounter())
    expect(r.ok && [r.item.id, r.item.origin]).toEqual(['mcq-001', 'ai'])
  })

  it('reports schema problems with paths', () => {
    const r = toItem({ ...MCQ, options: ['only one'] }, new IdCounter())
    expect(r.ok).toBe(false)
    expect(!r.ok && r.problems.join()).toMatch(/options/)
    const bluff = toItem(
      {
        ...TF,
        type: 'bluff',
        prompt: 'No blank here',
        answer: 'x',
        acceptedAnswers: [],
        aiDecoys: ['a', 'b'],
      },
      new IdCounter(),
    )
    expect(!bluff.ok && bluff.problems.join()).toContain('____')
  })
})

describe('checkItems', () => {
  const ids = new IdCounter()
  const conv = (raw: unknown) => {
    const r = toItem(raw, ids)
    if (!r.ok) throw new Error('fixture invalid')
    return r.item
  }

  it('turns verbatim-evidence warnings and validator errors into problems', () => {
    const good = conv(MCQ)
    const bad = conv(TF_BAD_QUOTE)
    const unknownConcept = conv({ ...TF, conceptIds: ['c-77'] })
    const r = checkItems([good, bad, unknownConcept], { ingest, pack, selected: null })
    expect(r.valid).toEqual([good])
    expect(r.invalid.map((i) => i.problems.join())).toEqual([
      expect.stringContaining('not found verbatim'),
      expect.stringContaining('unknown concept "c-77"'),
    ])
  })

  it('requires a reference to a selected slide', () => {
    const r = checkItems([conv(MCQ)], { ingest, pack, selected: new Set([3]) })
    expect(r.invalid[0]?.problems.join()).toContain('selected slides (3)')
  })
})
