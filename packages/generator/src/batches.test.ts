import { describe, expect, it } from 'vitest'
import { batchTargets, distribute, makeBatches } from './batches.ts'

describe('makeBatches', () => {
  it('splits slides in order', () => {
    expect(makeBatches([1, 2, 3, 5, 8], 2)).toEqual([[1, 2], [3, 5], [8]])
    expect(makeBatches([], 4)).toEqual([])
    expect(makeBatches([1, 2], 0)).toEqual([[1], [2]])
  })
})

describe('distribute', () => {
  it('splits in proportion and always adds up', () => {
    expect(distribute(12, [4, 4, 2])).toEqual([5, 5, 2])
    expect(distribute(1, [1, 1, 1])).toEqual([1, 0, 0])
    expect(distribute(7, [3, 1])).toEqual([5, 2])
    for (const total of [0, 1, 5, 13, 60]) {
      const parts = distribute(total, [3, 4, 4, 1])
      expect(parts.reduce((a, b) => a + b, 0)).toBe(total)
    }
  })

  it('returns zeros without weight', () => {
    expect(distribute(5, [0, 0])).toEqual([0, 0])
    expect(distribute(0, [1, 2])).toEqual([0, 0])
  })
})

describe('batchTargets', () => {
  it('gives every batch a share of every type', () => {
    const totals = {
      mcq: 12,
      truefalse: 6,
      oddOneOut: 0,
      ordering: 0,
      matching: 1,
      term: 8,
      bluff: 8,
      misconception: 4,
      label: 0,
      spotError: 0,
      puzzle: 1,
      opinion: 0,
    }
    const t = batchTargets(totals, [
      [1, 2, 3, 4],
      [5, 6, 7, 8],
      [9, 10],
    ])
    expect(t.map((x) => x.mcq)).toEqual([5, 5, 2])
    expect(t.map((x) => x.matching)).toEqual([1, 0, 0])
    expect(t.reduce((s, x) => s + x.term, 0)).toBe(8)
  })
})
