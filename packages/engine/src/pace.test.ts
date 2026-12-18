import { describe, expect, it } from 'vitest'
import {
  isPace,
  MIN_RESCALED_MS,
  PACE_STEPS,
  rescaleRemaining,
  shiftLimit,
  stepPace,
  toPace,
  withLiveTimeScale,
} from './pace.ts'
import { DEFAULT_SETTINGS } from './types.ts'

describe('pace steps', () => {
  it('steps up and down and stays at the ends', () => {
    expect(PACE_STEPS).toEqual([0.75, 1, 1.25, 1.5, 2])
    expect(stepPace(1, 1)).toBe(1.25)
    expect(stepPace(1.25, -1)).toBe(1)
    expect(stepPace(2, 1)).toBe(2)
    expect(stepPace(0.75, -1)).toBe(0.75)
    // Off-grid values snap to the next step in the asked direction.
    expect(stepPace(1.1, 1)).toBe(1.25)
    expect(stepPace(1.1, -1)).toBe(1)
  })

  it('accepts only the steps', () => {
    expect(isPace(1.25)).toBe(true)
    expect(isPace(3)).toBe(false)
    expect(isPace('1')).toBe(false)
    expect(toPace(1.5)).toBe(1.5)
    expect(toPace(undefined)).toBe(1)
    expect(toPace(0)).toBe(1)
  })
})

describe('rescaleRemaining', () => {
  it('scales the remaining time by the change of the phase length', () => {
    expect(rescaleRemaining(10_000, 20_000, 40_000)).toBe(20_000) // 1x -> 2x
    expect(rescaleRemaining(10_000, 20_000, 15_000)).toBe(7500) // 1x -> 0.75x
  })

  it('keeps phases whose length does not depend on the pace', () => {
    expect(rescaleRemaining(3000, 3000, 3000)).toBe(3000)
    expect(rescaleRemaining(3000, 0, 0)).toBe(3000)
    expect(rescaleRemaining(3000, null, null)).toBe(3000)
    expect(rescaleRemaining(3000, 0, 6000)).toBe(3000) // skipped length: no ratio
  })

  it('has no timer to move when there is none', () => {
    expect(rescaleRemaining(null, 20_000, 40_000)).toBeNull()
  })

  it('never ends a phase at once when shortening', () => {
    // 1.5 s left, 2x -> 0.75x would leave 563 ms: at least MIN_RESCALED_MS stays.
    expect(rescaleRemaining(1500, 40_000, 15_000)).toBe(MIN_RESCALED_MS)
    // Nearly expired: what was left stays (not lengthened by the floor either).
    expect(rescaleRemaining(200, 20_000, 15_000)).toBe(200)
    expect(rescaleRemaining(0, 20_000, 40_000)).toBe(0)
    expect(rescaleRemaining(-50, 20_000, 40_000)).toBe(0)
  })

  it('repeated changes compose (up and back down returns the same time)', () => {
    const up = rescaleRemaining(12_000, 20_000, 30_000) // 1x -> 1.5x
    const up2 = rescaleRemaining(up, 30_000, 40_000) // 1.5x -> 2x
    expect(up2).toBe(24_000)
    expect(rescaleRemaining(up2, 40_000, 20_000)).toBe(12_000) // back to 1x
  })

  it('works on a frozen (paused) remaining time the same way', () => {
    // The runner passes the frozen remaining time while paused; the function is time-free.
    expect(rescaleRemaining(4000, 20_000, 25_000)).toBe(5000)
  })
})

describe('shiftLimit', () => {
  it('moves a per-item limit by the change of the remaining time', () => {
    expect(shiftLimit(20_000, { fromMs: 10_000, toMs: 20_000 })).toBe(30_000)
    expect(shiftLimit(20_000, { fromMs: 10_000, toMs: 7500 })).toBe(17_500)
    expect(shiftLimit(0, { fromMs: 10_000, toMs: 20_000 })).toBe(0)
    expect(shiftLimit(1000, { fromMs: 5000, toMs: 0 })).toBe(1)
  })
})

describe('withLiveTimeScale', () => {
  it('reads the time scale live and copies the rest', () => {
    let pace = 1
    const s = withLiveTimeScale({ ...DEFAULT_SETTINGS, qteEnabled: false }, () => pace * 1.5)
    expect(s.timeScale).toBe(1.5)
    pace = 2
    expect(s.timeScale).toBe(3)
    expect(s.qteEnabled).toBe(false)
    expect(JSON.parse(JSON.stringify(s)).timeScale).toBe(3)
  })
})
