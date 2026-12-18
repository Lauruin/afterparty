/** Scoring, architecture §7.3. All pure. */

/** Round to the nearest 10. */
export function round10(n: number): number {
  return Math.round(n / 10) * 10
}

function timeFraction(elapsedMs: number, limitMs: number): number {
  if (!(limitMs > 0)) return 1
  return Math.min(1, Math.max(0, elapsedMs / limitMs))
}

/** 1000 at elapsed 0, 500 at the limit (or later), rounded to 10. */
export function speedPoints(elapsedMs: number, limitMs: number): number {
  return round10(500 + 500 * (1 - timeFraction(elapsedMs, limitMs)))
}

/** `streak` = consecutive correct answers including the current one.
 * +50 per answer from the 2nd to the 6th, so 0..250. */
export function streakBonus(streak: number): number {
  return 50 * Math.min(Math.max(streak - 1, 0), 5)
}

export interface ScoreCorrectInput {
  elapsedMs: number
  limitMs: number
  /** Consecutive correct answers including this one (1 = first). */
  streak: number
  /** 1 normally, 1.5 for a risky choice. Applied to speed points plus streak bonus. */
  multiplier?: number
}

export function scoreCorrect(i: ScoreCorrectInput): number {
  const base = speedPoints(i.elapsedMs, i.limitMs) + streakBonus(i.streak)
  return round10(base * (i.multiplier ?? 1))
}

export interface PartialCreditInput {
  /** Fraction correct, 0..1. */
  fraction: number
  allCorrect: boolean
  elapsedMs: number
  limitMs: number
}

/** round10(1000 * fraction), plus a speed bonus of up to 200 only when everything is correct. */
export function partialCredit(i: PartialCreditInput): number {
  const fraction = Math.min(1, Math.max(0, i.fraction))
  const bonus = i.allCorrect ? 200 * (1 - timeFraction(i.elapsedMs, i.limitMs)) : 0
  return round10(1000 * fraction) + round10(bonus)
}
