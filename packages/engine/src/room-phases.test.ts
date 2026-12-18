import { describe, expect, it } from 'vitest'
import { isStepPhase, STEP_PHASES } from './room-phases.ts'

describe('isStepPhase', () => {
  it('accepts the phases next/skip act on, including map, shop and bets', () => {
    for (const p of STEP_PHASES) expect(isStepPhase(p)).toBe(true)
    expect(isStepPhase('map')).toBe(true)
    expect(isStepPhase('shop')).toBe(true)
  })
  it('rejects phases without a step', () => {
    for (const p of ['lobby', 'planning', 'final', 'ended', '', 'Round']) {
      expect(isStepPhase(p)).toBe(false)
    }
  })
})
