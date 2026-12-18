import { describe, expect, it } from 'vitest'
import { createPhaseRunner, type PhaseDef } from './phase-machine.ts'

interface S {
  log: string[]
  answered: boolean
}

function setup(durations: Array<number | null> = [1000, null, 500]) {
  const state: S = { log: [], answered: false }
  const phases: PhaseDef<S, string>[] = durations.map((d, i) => ({
    id: `p${i}`,
    durationMs: () => d,
    onEnter: (_c, s) => s.log.push(`enter p${i}`),
    onExit: (_c, s) => s.log.push(`exit p${i}`),
    canEndEarly: i === 0 ? (_c, s) => s.answered : undefined,
  }))
  const runner = createPhaseRunner(phases, { ctx: 'ctx', state })
  return { runner, state }
}

describe('phase runner', () => {
  it('starts, runs by timer and finishes', () => {
    const { runner, state } = setup()
    expect(runner.current()).toBeNull()
    expect(runner.tick(0)).toBe(false)
    runner.start(100)
    runner.start(999) // ignored
    expect(runner.current()?.id).toBe('p0')
    expect(runner.phaseEndsAt).toBe(1100)
    expect(runner.tick(1099)).toBe(false)
    expect(runner.tick(1100)).toBe(true)
    expect(runner.current()?.id).toBe('p1')
    expect(runner.phaseEndsAt).toBe(0)
    expect(runner.tick(999_999)).toBe(false) // waits for host
    expect(runner.next(2000)).toBe(true)
    expect(runner.phaseEndsAt).toBe(2500)
    expect(runner.tick(2500)).toBe(true)
    expect(runner.isDone()).toBe(true)
    expect(runner.current()).toBeNull()
    expect(runner.currentIndex()).toBe(2)
    expect(runner.next(3000)).toBe(false)
    expect(runner.tick(4000)).toBe(false)
    expect(state.log).toEqual(['enter p0', 'exit p0', 'enter p1', 'exit p1', 'enter p2', 'exit p2'])
  })

  it('ends early when canEndEarly', () => {
    const { runner, state } = setup()
    runner.start(0)
    expect(runner.tick(10)).toBe(false)
    state.answered = true
    expect(runner.tick(10)).toBe(true)
    expect(runner.current()?.id).toBe('p1')
  })

  it('pause freezes remaining time and resume restores it', () => {
    const { runner } = setup()
    runner.start(0)
    runner.pause(400)
    expect(runner.isPaused()).toBe(true)
    expect(runner.phaseEndsAt).toBe(0)
    expect(runner.remainingMs(5000)).toBe(600)
    expect(runner.tick(50_000)).toBe(false)
    runner.pause(60_000) // idempotent
    runner.resume(100_000)
    expect(runner.isPaused()).toBe(false)
    expect(runner.phaseEndsAt).toBe(100_600)
    expect(runner.remainingMs(100_100)).toBe(500)
    expect(runner.tick(100_600)).toBe(true)
    runner.resume(1) // no-op when not paused
  })

  it('pause on a timer-less phase', () => {
    const { runner } = setup([null])
    runner.start(0)
    expect(runner.remainingMs(10)).toBeNull()
    runner.pause(10)
    expect(runner.remainingMs(20)).toBeNull()
    runner.resume(30)
    expect(runner.phaseEndsAt).toBe(0)
  })

  it('next un-pauses and advances', () => {
    const { runner } = setup()
    runner.start(0)
    runner.pause(100)
    expect(runner.next(200)).toBe(true)
    expect(runner.isPaused()).toBe(false)
    expect(runner.current()?.id).toBe('p1')
  })

  it('handles zero phases, pre-start calls and negative durations', () => {
    const empty = createPhaseRunner<S, string>([], { ctx: '', state: { log: [], answered: false } })
    expect(empty.isDone()).toBe(false)
    empty.start(0)
    expect(empty.isDone()).toBe(true)
    const { runner } = setup([-5])
    expect(runner.next(0)).toBe(false)
    runner.pause(0)
    expect(runner.remainingMs(0)).toBeNull()
    runner.start(10)
    expect(runner.phaseEndsAt).toBe(10)
    const zero = setup([0]).runner
    zero.start(0)
    expect(zero.tick(0)).toBe(true)
    expect(zero.isDone()).toBe(true)
    expect(runner.tick(10)).toBe(true) // negative duration clamps to 0
  })

  it('setRemaining moves a running timer, a frozen one, and ignores untimed phases', () => {
    const { runner } = setup([1000, null, 500])
    runner.start(0)
    runner.setRemaining(400, 2000)
    expect(runner.phaseEndsAt).toBe(2400)
    expect(runner.remainingMs(400)).toBe(2000)
    runner.pause(1400)
    expect(runner.remainingMs(1400)).toBe(1000)
    runner.setRemaining(1500, 3000)
    expect(runner.remainingMs(9999)).toBe(3000)
    runner.resume(10_000)
    expect(runner.phaseEndsAt).toBe(13_000)
    expect(runner.tick(12_999)).toBe(false)
    expect(runner.tick(13_000)).toBe(true)
    runner.setRemaining(13_000, 500) // untimed p1: no timer appears
    expect(runner.phaseEndsAt).toBe(0)
    expect(runner.remainingMs(13_000)).toBeNull()
  })
})
