/** Phases whose phone view takes input against a running deadline (`phaseEndsAt`). */
const TIMED_PHASES: ReadonlySet<string> = new Set(['round', 'shop', 'bets'])

/** Show the slim phone countdown: a timed phase and a deadline still in the future. */
export function shouldShowPhoneCountdown(phase: string, endsAt: number, now: number): boolean {
  return TIMED_PHASES.has(phase) && endsAt > 0 && endsAt > now
}

/** Whole seconds left (rounded up, never negative). */
export function secondsLeft(endsAt: number, now: number): number {
  return Math.max(0, Math.ceil((endsAt - now) / 1000))
}

/** Bar fill 0..1 against the longest span seen for this deadline; 1 when unknown. */
export function barFraction(endsAt: number, now: number, totalMs: number): number {
  if (totalMs <= 0) return 1
  return Math.min(1, Math.max(0, (endsAt - now) / totalMs))
}
