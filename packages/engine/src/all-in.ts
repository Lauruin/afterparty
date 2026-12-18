import type { AnswerLogEntry } from './types.ts'

/**
 * All-in wager modifier (T6.3, docs/game-modes.md "all-in", D70). Pure.
 * Before each item of the final pop-quiz round players pick a confidence of 1×, 2× or 3×.
 */

export const CONFIDENCE_LEVELS = [1, 2, 3] as const
export type Confidence = (typeof CONFIDENCE_LEVELS)[number]

/** Points lost per extra multiplier step on a wrong answer (or no answer). */
export const ALL_IN_STEP_PENALTY = 500

export function isConfidence(v: unknown): v is Confidence {
  return v === 1 || v === 2 || v === 3
}

/**
 * The all-in round: the session's last round when the session has at least 2 rounds (the
 * director's finale slot is always last). Only pop-quiz applies it.
 */
export function isFinalRound(roundIndex: number, roundCount: number): boolean {
  return roundCount >= 2 && roundIndex === roundCount - 1
}

/** Score change for a wrong answer: -(multiplier - 1) × 500 (0 at 1×). Total floor is the runner's. */
export function allInPenalty(confidence: Confidence): number {
  return (1 - confidence) * ALL_IN_STEP_PENALTY
}

/** How many players picked 1×, 2×, 3× (index 0..2); counts only, never who. */
export function confidenceCounts(
  picks: Readonly<Record<string, Confidence>>,
): [number, number, number] {
  const values = Object.values(picks)
  return [1, 2, 3].map((level) => values.filter((c) => c === level).length) as [
    number,
    number,
    number,
  ]
}

export interface Calibration {
  /** Judged all-in answers (a time-out counts as wrong). */
  answers: number
  /** Mean confidence, 1..3. */
  avgConfidence: number
  /** Share of correct answers, 0..1. */
  accuracy: number
  /** Per confidence level: answers and accuracy (null without answers). */
  byLevel: { confidence: Confidence; answers: number; accuracy: number | null }[]
}

/** Calibration for the report: average confidence vs accuracy over logged all-in answers. */
export function calibration(log: readonly AnswerLogEntry[]): Calibration | null {
  const judged = log.filter(
    (e): e is AnswerLogEntry & { confidence: Confidence } =>
      isConfidence(e.confidence) && e.correct !== null,
  )
  if (judged.length === 0) return null
  const correct = judged.filter((e) => e.correct).length
  const sum = judged.reduce((s, e) => s + e.confidence, 0)
  return {
    answers: judged.length,
    avgConfidence: Math.round((sum / judged.length) * 100) / 100,
    accuracy: correct / judged.length,
    byLevel: CONFIDENCE_LEVELS.map((confidence) => {
      const at = judged.filter((e) => e.confidence === confidence)
      return {
        confidence,
        answers: at.length,
        accuracy: at.length > 0 ? at.filter((e) => e.correct).length / at.length : null,
      }
    }),
  }
}
