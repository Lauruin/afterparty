/**
 * Pure phase runner (architecture §6). No timers: the caller feeds the current time into
 * `tick(now)`, so everything is testable with fake time.
 */

/** What the runner needs from the round: a context passed to callbacks and the mode state. */
export interface PhaseRunnerEnv<S, C = unknown> {
  ctx: C
  state: S
}

export interface PhaseDef<S, C = unknown> {
  /** e.g. 'question', 'answer', 'reveal'. */
  id: string
  /** Duration in ms; `null` = waits for `next()` (host:next). */
  durationMs(ctx: C, s: S): number | null
  /** e.g. all connected players answered. Checked on every tick. */
  canEndEarly?(ctx: C, s: S): boolean
  onEnter?(ctx: C, s: S): void
  onExit?(ctx: C, s: S): void
}

export interface PhaseRunner<S, C = unknown> {
  /** Enter the first phase. No-op if already started. */
  start(now: number): void
  /** Advance when the timer elapsed or `canEndEarly`. Returns true if the phase changed. */
  tick(now: number): boolean
  /** Host "next": leave the current phase now. Also un-pauses. Returns true if it advanced. */
  next(now: number): boolean
  /** Freeze the remaining time. */
  pause(now: number): void
  resume(now: number): void
  current(): PhaseDef<S, C> | null
  currentIndex(): number
  isDone(): boolean
  isPaused(): boolean
  /** Remaining ms in the current phase, `null` when it has no timer. */
  remainingMs(now: number): number | null
  /**
   * Moves the current phase's timer so `ms` are left (live pace change, T7.16); while paused
   * the frozen time changes. No-op when the phase has no timer.
   */
  setRemaining(now: number, ms: number): void
  /** Absolute end time of the current phase; 0 when there is no timer (or while paused). */
  readonly phaseEndsAt: number
}

export function createPhaseRunner<S, C = unknown>(
  phases: readonly PhaseDef<S, C>[],
  env: PhaseRunnerEnv<S, C>,
): PhaseRunner<S, C> {
  let index = -1
  let started = false
  let done = false
  let paused = false
  let endsAt = 0
  /** Whether the current phase has a running timer (endsAt can legitimately be 0 in tests). */
  let timed = false
  /** Remaining time captured at pause; null = no timer. */
  let frozenRemaining: number | null = null

  function enter(i: number, now: number): void {
    index = i
    const phase = phases[i] as PhaseDef<S, C>
    phase.onEnter?.(env.ctx, env.state)
    const d = phase.durationMs(env.ctx, env.state)
    timed = d !== null
    endsAt = d === null ? 0 : now + Math.max(0, d)
  }

  function advance(now: number): void {
    const phase = phases[index]
    phase?.onExit?.(env.ctx, env.state)
    if (index + 1 >= phases.length) {
      done = true
      timed = false
      endsAt = 0
      return
    }
    enter(index + 1, now)
  }

  return {
    start(now) {
      if (started) return
      started = true
      if (phases.length === 0) {
        done = true
        return
      }
      enter(0, now)
    },
    tick(now) {
      if (!started || done || paused) return false
      const phase = phases[index] as PhaseDef<S, C>
      const timeUp = timed && now >= endsAt
      if (timeUp || phase.canEndEarly?.(env.ctx, env.state) === true) {
        advance(now)
        return true
      }
      return false
    },
    next(now) {
      if (!started || done) return false
      paused = false
      frozenRemaining = null
      advance(now)
      return true
    },
    pause(now) {
      if (!started || done || paused) return
      paused = true
      frozenRemaining = timed ? Math.max(0, endsAt - now) : null
      timed = false
      endsAt = 0
    },
    resume(now) {
      if (!paused) return
      paused = false
      timed = frozenRemaining !== null
      endsAt = frozenRemaining === null ? 0 : now + frozenRemaining
      frozenRemaining = null
    },
    current: () => (started && !done ? (phases[index] ?? null) : null),
    currentIndex: () => index,
    isDone: () => done,
    isPaused: () => paused,
    remainingMs(now) {
      if (!started || done) return null
      if (paused) return frozenRemaining
      return timed ? Math.max(0, endsAt - now) : null
    },
    setRemaining(now, ms) {
      if (!started || done) return
      const left = Math.max(0, ms)
      if (paused) {
        if (frozenRemaining !== null) frozenRemaining = left
      } else if (timed) endsAt = now + left
    },
    get phaseEndsAt() {
      return endsAt
    },
  }
}
