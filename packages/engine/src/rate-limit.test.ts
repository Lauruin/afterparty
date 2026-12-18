import { describe, expect, it } from 'vitest'
import { TokenBucket } from './rate-limit.ts'

describe('TokenBucket', () => {
  it('allows a burst up to capacity then blocks', () => {
    const b = new TokenBucket(3, 1)
    expect([b.allow(0), b.allow(0), b.allow(0), b.allow(0)]).toEqual([true, true, true, false])
  })
  it('refills over time and caps at capacity', () => {
    const b = new TokenBucket(2, 2)
    b.allow(0)
    b.allow(0)
    expect(b.allow(0)).toBe(false)
    expect(b.allow(500)).toBe(true)
    expect(b.allow(500)).toBe(false)
    expect(b.allow(100_000)).toBe(true)
    expect(b.allow(100_000)).toBe(true)
    expect(b.allow(100_000)).toBe(false)
  })
  it('ignores clock going backwards and supports cost', () => {
    const b = new TokenBucket(2, 1)
    expect(b.allow(1000, 2)).toBe(true)
    expect(b.allow(500)).toBe(false)
    expect(b.allow(2000)).toBe(true)
  })
  it('refunds up to capacity and reports the tokens left', () => {
    const b = new TokenBucket(2, 1)
    expect(b.available(0)).toBe(2)
    b.allow(0)
    b.allow(0)
    expect(b.available(0)).toBe(0)
    b.refund()
    expect(b.allow(0)).toBe(true)
    expect(b.allow(0)).toBe(false)
    b.refund(5)
    expect(b.available(0)).toBe(2)
    expect([b.allow(0), b.allow(0), b.allow(0)]).toEqual([true, true, false])
    expect(b.available(1500)).toBe(1.5)
  })
})
