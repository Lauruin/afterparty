import { describe, expect, it } from 'vitest'
import {
  type PhaseSnapshot,
  PhaseWatch,
  parsePlaytestOptions,
  shotKey,
  shotName,
  UNTIMED_LIMIT_MS,
} from './playtest-lib.ts'

const snap = (over: Partial<PhaseSnapshot> = {}): PhaseSnapshot => ({
  phase: 'round',
  roundIndex: 0,
  modeId: 'pop-quiz',
  modePhase: 'question',
  phaseEndsAt: 0,
  paused: false,
  ...over,
})

describe('parsePlaytestOptions', () => {
  it('has defaults', () => {
    const o = parsePlaytestOptions({})
    expect(o.pack).toBe('bike-gears')
    expect(o.bots).toBe(10)
    expect(o.modes).toEqual([])
  })
  it('parses modes and numbers', () => {
    const o = parsePlaytestOptions({
      modes: 'pop-quiz, fork-in-the-road,',
      bots: '40',
      port: '2724',
    })
    expect(o.modes).toEqual(['pop-quiz', 'fork-in-the-road'])
    expect(o.bots).toBe(40)
    expect(o.port).toBe(2724)
  })
  it('rejects bad input with a readable message', () => {
    expect(() => parsePlaytestOptions({ bots: '999' })).toThrow('--bots')
    expect(() => parsePlaytestOptions({ bots: 'x' })).toThrow('--bots')
    expect(() => parsePlaytestOptions({ pack: '../etc' })).toThrow('--pack')
    expect(() => parsePlaytestOptions({ duration: '1' })).toThrow('--duration')
  })
})

describe('PhaseWatch', () => {
  it('reports changes', () => {
    const w = new PhaseWatch()
    expect(w.update(snap(), 0)).toBe(true)
    expect(w.update(snap(), 10)).toBe(false)
    expect(w.update(snap({ modePhase: 'reveal' }), 20)).toBe(true)
  })
  it('flags a timed phase 5 s after its end, not before', () => {
    const w = new PhaseWatch()
    w.update(snap({ phaseEndsAt: 20_000 }), 0)
    expect(w.stuckReason(24_999)).toBeNull()
    expect(w.stuckReason(25_001)).toContain('past its end')
  })
  it('a new timer (next question) counts as progress', () => {
    const w = new PhaseWatch()
    w.update(snap({ phaseEndsAt: 20_000 }), 0)
    expect(w.update(snap({ phaseEndsAt: 60_000 }), 21_000)).toBe(true)
    expect(w.stuckReason(30_000)).toBeNull()
  })
  it('flags an untimed phase after the limit', () => {
    const w = new PhaseWatch()
    w.update(snap({ phase: 'shop', modeId: '', modePhase: '' }), 1000)
    expect(w.stuckReason(1000 + UNTIMED_LIMIT_MS - 1)).toBeNull()
    expect(w.stuckReason(1000 + UNTIMED_LIMIT_MS + 1)).toContain('no timer')
  })
  it('never flags lobby, final or a paused session', () => {
    const w = new PhaseWatch()
    w.update(snap({ phase: 'lobby', phaseEndsAt: 1 }), 0)
    expect(w.stuckReason(10 ** 9)).toBeNull()
    w.update(snap({ phase: 'final' }), 0)
    expect(w.stuckReason(10 ** 9)).toBeNull()
    w.update(snap({ paused: true, phaseEndsAt: 1 }), 0)
    expect(w.stuckReason(10 ** 9)).toBeNull()
  })
  it('restarts the untimed clock when unpaused', () => {
    const w = new PhaseWatch()
    w.update(snap({ paused: true }), 0)
    w.update(snap({ paused: false }), 500_000)
    expect(w.stuckReason(500_000 + 1000)).toBeNull()
  })
  it('has nothing to report before the first state', () => {
    expect(new PhaseWatch().stuckReason(10 ** 9)).toBeNull()
  })
})

describe('screenshot names', () => {
  it('names round phases with a 1-based round', () => {
    expect(shotName(3, snap({ roundIndex: 1 }), 'host')).toBe('03-r2-pop-quiz-question-host.png')
  })
  it('names session phases with the phase', () => {
    expect(shotName(12, snap({ phase: 'final', modeId: '', modePhase: '' }), 'phone-360')).toBe(
      '12-final-phone-360.png',
    )
  })
  it('sanitises odd characters', () => {
    expect(shotName(1, snap({ modePhase: 'a b/c' }), 'host')).toBe('01-r1-pop-quiz-a-b-c-host.png')
  })
  it('keys ignore round and timer', () => {
    expect(shotKey(snap({ roundIndex: 0 }))).toBe(shotKey(snap({ roundIndex: 4, phaseEndsAt: 9 })))
  })
})
