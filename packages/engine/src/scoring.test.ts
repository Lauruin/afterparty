import { describe, expect, it } from 'vitest'
import { partialCredit, round10, scoreCorrect, speedPoints, streakBonus } from './scoring.ts'

describe('scoring', () => {
  it('round10', () => {
    expect(round10(724)).toBe(720)
    expect(round10(725)).toBe(730)
    expect(round10(0)).toBe(0)
  })

  it('speedPoints boundaries', () => {
    expect(speedPoints(0, 10000)).toBe(1000)
    expect(speedPoints(10000, 10000)).toBe(500)
    expect(speedPoints(5000, 10000)).toBe(750)
    expect(speedPoints(-100, 10000)).toBe(1000)
    expect(speedPoints(99999, 10000)).toBe(500)
    expect(speedPoints(1, 0)).toBe(500)
  })

  it('streakBonus caps at +250', () => {
    expect(streakBonus(0)).toBe(0)
    expect(streakBonus(1)).toBe(0)
    expect(streakBonus(2)).toBe(50)
    expect(streakBonus(6)).toBe(250)
    expect(streakBonus(7)).toBe(250)
    expect(streakBonus(100)).toBe(250)
  })

  it('scoreCorrect combines speed, streak and multiplier', () => {
    expect(scoreCorrect({ elapsedMs: 0, limitMs: 10000, streak: 1 })).toBe(1000)
    expect(scoreCorrect({ elapsedMs: 0, limitMs: 10000, streak: 6 })).toBe(1250)
    expect(scoreCorrect({ elapsedMs: 10000, limitMs: 10000, streak: 1 })).toBe(500)
    expect(scoreCorrect({ elapsedMs: 10000, limitMs: 10000, streak: 1, multiplier: 1.5 })).toBe(750)
    expect(scoreCorrect({ elapsedMs: 0, limitMs: 10000, streak: 2, multiplier: 1.5 })).toBe(1580)
  })

  it('partialCredit', () => {
    expect(partialCredit({ fraction: 0.5, allCorrect: false, elapsedMs: 0, limitMs: 10000 })).toBe(
      500,
    )
    expect(partialCredit({ fraction: 1, allCorrect: true, elapsedMs: 0, limitMs: 10000 })).toBe(
      1200,
    )
    expect(partialCredit({ fraction: 1, allCorrect: true, elapsedMs: 10000, limitMs: 10000 })).toBe(
      1000,
    )
    expect(partialCredit({ fraction: 0.66, allCorrect: false, elapsedMs: 0, limitMs: 1000 })).toBe(
      660,
    )
    expect(partialCredit({ fraction: 2, allCorrect: false, elapsedMs: 0, limitMs: 1000 })).toBe(
      1000,
    )
    expect(partialCredit({ fraction: -1, allCorrect: false, elapsedMs: 0, limitMs: 1000 })).toBe(0)
  })
})
