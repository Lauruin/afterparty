import type { SessionSettings } from './types.ts'

/**
 * Live speed control (T7.16, D92). The pace multiplies every time limit that the session time
 * scale used to fix at the start: 2 = twice the time ("more time"), 0.75 = a quarter less.
 * The Studio `timeScale` setting is only the starting pace.
 */
export const PACE_STEPS = [0.75, 1, 1.25, 1.5, 2] as const
export type Pace = (typeof PACE_STEPS)[number]
export const MIN_PACE: Pace = 0.75
export const MAX_PACE: Pace = 2

/** A pace change never leaves less than this on the clock (unless less was left already). */
export const MIN_RESCALED_MS = 1000

export function isPace(v: unknown): v is Pace {
  return PACE_STEPS.includes(v as Pace)
}

/** The setting as a pace; anything that is not a step counts as 1. */
export function toPace(v: unknown): Pace {
  return isPace(v) ? v : 1
}

/** The next step up (+1, "more time") or down (-1, "less time"); stays at the ends. */
export function stepPace(current: number, dir: 1 | -1): Pace {
  if (dir > 0) return PACE_STEPS.find((p) => p > current) ?? MAX_PACE
  return PACE_STEPS.findLast((p) => p < current) ?? MIN_PACE
}

/**
 * Remaining time of a running timer after a pace change. `fromMs`/`toMs` are the length of the
 * same phase at the old and the new pace: a phase whose length does not depend on the pace
 * (equal or zero lengths) keeps its time. Shortening never drops below `minMs` (or what was
 * left, if that is less), so a change never ends a phase at once. `null` = no timer.
 */
export function rescaleRemaining(
  remainingMs: number | null,
  fromMs: number | null,
  toMs: number | null,
  minMs = MIN_RESCALED_MS,
): number | null {
  if (remainingMs === null) return null
  const left = Math.max(0, remainingMs)
  if (left === 0 || !fromMs || !toMs || fromMs <= 0 || toMs <= 0 || fromMs === toMs) return left
  const next = Math.round((left * toMs) / fromMs)
  return Math.max(next, Math.min(left, minMs))
}

/** How a running timer moved: remaining ms before and after the change. */
export interface TimerChange {
  fromMs: number
  toMs: number
}

/**
 * A mode's own per-item limit (used for speed points and hints) follows a timer change: it
 * grows or shrinks by exactly as much as the remaining time did. 0 = no limit, stays 0.
 */
export function shiftLimit(limitMs: number, change: TimerChange): number {
  if (limitMs <= 0) return limitMs
  return Math.max(1, Math.round(limitMs + change.toMs - change.fromMs))
}

/**
 * Settings whose `timeScale` is read live from `scale()` (a getter), so modes that read it when
 * a phase starts follow pace changes. Everything else is copied.
 */
export function withLiveTimeScale(settings: SessionSettings, scale: () => number): SessionSettings {
  const out = { ...settings }
  Object.defineProperty(out, 'timeScale', { get: scale, enumerable: true })
  return out
}
