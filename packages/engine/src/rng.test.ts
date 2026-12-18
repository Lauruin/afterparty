import { describe, expect, it } from 'vitest'
import { createRng } from './rng.ts'

describe('rng', () => {
  it('is deterministic per seed', () => {
    const a = createRng(42)
    const b = createRng(42)
    const sa = Array.from({ length: 10 }, () => a.next())
    const sb = Array.from({ length: 10 }, () => b.next())
    expect(sa).toEqual(sb)
    expect(createRng(43).next()).not.toBe(sa[0])
  })

  it('matches known mulberry32 output', () => {
    // reference: mulberry32(1) first value
    expect(createRng(1).next()).toBeCloseTo(0.6270739405881613, 12)
  })

  it('next is in [0,1)', () => {
    const r = createRng(7)
    for (let i = 0; i < 1000; i++) {
      const v = r.next()
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThan(1)
    }
  })

  it('int is inclusive and handles swapped bounds', () => {
    const r = createRng(3)
    const seen = new Set<number>()
    for (let i = 0; i < 500; i++) seen.add(r.int(1, 3))
    expect([...seen].sort()).toEqual([1, 2, 3])
    expect(createRng(3).int(5, 5)).toBe(5)
    const v = createRng(9).int(10, 1)
    expect(v).toBeGreaterThanOrEqual(1)
    expect(v).toBeLessThanOrEqual(10)
  })

  it('pick returns an element and throws when empty', () => {
    const r = createRng(5)
    expect(['a', 'b', 'c']).toContain(r.pick(['a', 'b', 'c']))
    expect(() => r.pick([])).toThrow()
  })

  it('shuffle returns a new permutation, deterministic', () => {
    const input = [1, 2, 3, 4, 5, 6, 7, 8]
    const out = createRng(11).shuffle(input)
    expect(out).not.toBe(input)
    expect(input).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
    expect([...out].sort((x, y) => x - y)).toEqual(input)
    expect(createRng(11).shuffle(input)).toEqual(out)
  })

  it('fork gives independent, reproducible streams', () => {
    const parent = createRng(100)
    const first = parent.fork('plan').next()
    parent.next()
    parent.next()
    expect(parent.fork('plan').next()).toBe(first)
    expect(parent.fork('other').next()).not.toBe(first)
    expect(createRng(101).fork('plan').next()).not.toBe(first)
  })
})
