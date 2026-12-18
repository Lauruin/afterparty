import type { Item, McqItem } from '@afterparty/pack-schema'
import { describe, expect, it } from 'vitest'
import { balanceMcq, itemsByType, renumber } from './finalize-items.ts'

const mcq = (id: string, correctIndex: number, n = 4): McqItem => ({
  id,
  type: 'mcq',
  conceptIds: ['c-01'],
  difficulty: 1,
  bloom: 'remember',
  slideRefs: [1],
  evidence: [],
  explanation: 'x',
  origin: 'ai',
  prompt: `Q ${id}?`,
  options: ['A', 'B', 'C', 'D'].slice(0, n),
  correctIndex,
})

describe('balanceMcq', () => {
  it('spreads correct positions and keeps the correct option text', () => {
    const items = [
      mcq('mcq-001', 0),
      mcq('mcq-002', 0),
      mcq('mcq-003', 0),
      mcq('mcq-004', 0),
      mcq('mcq-005', 0),
    ]
    const out = balanceMcq(items) as McqItem[]
    expect(out.map((m) => m.correctIndex)).toEqual([0, 1, 2, 3, 0])
    for (const m of out) expect(m.options[m.correctIndex]).toBe('A')
    expect(out[1]?.options).toEqual(['B', 'A', 'C', 'D'])
  })

  it('respects 3-option items and leaves other types alone', () => {
    const tf = { ...mcq('x', 0), type: 'truefalse' } as unknown as Item
    const out = balanceMcq([
      mcq('mcq-001', 2, 3),
      mcq('mcq-002', 2, 3),
      mcq('mcq-003', 2, 3),
      mcq('mcq-004', 2, 3),
      tf,
    ]) as McqItem[]
    expect(out.slice(0, 4).map((m) => m.correctIndex)).toEqual([0, 1, 2, 0])
    expect(out[4]).toBe(tf)
  })
})

describe('renumber and itemsByType', () => {
  it('numbers per type in order and groups in type order', () => {
    const tf = { ...mcq('tf-009', 0), type: 'truefalse' } as unknown as Item
    const out = renumber([mcq('mcq-007', 0), tf, mcq('mcq-001', 0)])
    expect(out.map((i) => i.id)).toEqual(['mcq-001', 'tf-001', 'mcq-002'])
    expect([...itemsByType(out).keys()]).toEqual(['mcq', 'truefalse'])
  })
})
