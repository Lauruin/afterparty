import { describe, expect, it } from 'vitest'
import { barFraction, secondsLeft, shouldShowPhoneCountdown } from './phone-countdown.ts'

describe('phone countdown', () => {
  it('shows only in timed phases with a future deadline', () => {
    expect(shouldShowPhoneCountdown('round', 5000, 1000)).toBe(true)
    expect(shouldShowPhoneCountdown('shop', 5000, 1000)).toBe(true)
    expect(shouldShowPhoneCountdown('bets', 5000, 1000)).toBe(true)
    expect(shouldShowPhoneCountdown('lobby', 5000, 1000)).toBe(false)
    expect(shouldShowPhoneCountdown('final', 5000, 1000)).toBe(false)
    expect(shouldShowPhoneCountdown('round', 0, 1000)).toBe(false)
    expect(shouldShowPhoneCountdown('round', 1000, 1000)).toBe(false)
    expect(shouldShowPhoneCountdown('round', 900, 1000)).toBe(false)
  })
  it('rounds seconds up and never goes negative', () => {
    expect(secondsLeft(10_001, 0)).toBe(11)
    expect(secondsLeft(10_000, 0)).toBe(10)
    expect(secondsLeft(500, 1000)).toBe(0)
  })
  it('clamps the bar fraction', () => {
    expect(barFraction(5000, 0, 10_000)).toBe(0.5)
    expect(barFraction(5000, 0, 0)).toBe(1)
    expect(barFraction(20_000, 0, 10_000)).toBe(1)
    expect(barFraction(0, 1000, 10_000)).toBe(0)
  })
})
