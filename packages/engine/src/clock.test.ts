import { describe, expect, it } from 'vitest'
import { answerElapsedMs, estimateOffset, remainingMs } from './clock.ts'

describe('estimateOffset', () => {
  it('uses the lowest-RTT sample', () => {
    const offset = estimateOffset([
      { sentAt: 1000, receivedAt: 1400, serverNow: 5300 }, // rtt 400, offset 4100
      { sentAt: 2000, receivedAt: 2040, serverNow: 6020 }, // rtt 40, offset 4000
      { sentAt: 3000, receivedAt: 3200, serverNow: 7200 }, // rtt 200
    ])
    expect(offset).toBe(4000)
  })
  it('returns 0 without (valid) samples', () => {
    expect(estimateOffset([])).toBe(0)
    expect(estimateOffset([{ sentAt: 10, receivedAt: 5, serverNow: 1 }])).toBe(0)
  })
})

describe('remainingMs', () => {
  it('applies the offset and clamps at 0', () => {
    expect(remainingMs(10_000, 5_000, 1_000)).toBe(4_000)
    expect(remainingMs(10_000, 20_000, 0)).toBe(0)
  })
})

describe('answerElapsedMs', () => {
  it('subtracts half the RTT', () => {
    expect(answerElapsedMs({ receivedAt: 3000, shownAt: 1000, rttMs: 100, limitMs: 10000 })).toBe(
      1950,
    )
  })
  it('caps the compensation at 300 ms', () => {
    expect(answerElapsedMs({ receivedAt: 3000, shownAt: 1000, rttMs: 2000, limitMs: 10000 })).toBe(
      1700,
    )
  })
  it('clamps to [0, limit]', () => {
    expect(answerElapsedMs({ receivedAt: 1010, shownAt: 1000, rttMs: 200, limitMs: 10000 })).toBe(0)
    expect(answerElapsedMs({ receivedAt: 99000, shownAt: 1000, rttMs: 0, limitMs: 10000 })).toBe(
      10000,
    )
    expect(answerElapsedMs({ receivedAt: 2000, shownAt: 1000, rttMs: -50, limitMs: 10000 })).toBe(
      1000,
    )
  })
})
