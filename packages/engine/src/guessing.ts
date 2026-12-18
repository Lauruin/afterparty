import { isClose, isMatch } from './match.ts'
import type { Rng } from './rng.ts'
import { round10 } from './scoring.ts'
import { cleanEntry } from './text-input.ts'

/**
 * Shared rules for "one player performs, everyone else guesses" modes (dont-say-it, sketch-it;
 * docs/game-modes.md#dont-say-it): turn order, private guess checking and scoring.
 */

export const GUESS_MAX_LENGTH = 40
export const GUESS_MIN_POINTS = 300
export const PERFORMER_POINTS_PER_SOLVER = 200
export const PERFORMER_MAX_POINTS = 2000

/** Next performer: connected players who have not performed yet are preferred, chosen by RNG. */
export function nextPerformer(
  connected: readonly string[],
  performed: readonly string[],
  rng: Rng,
): string | null {
  if (connected.length === 0) return null
  const fresh = connected.filter((id) => !performed.includes(id))
  return rng.pick(fresh.length > 0 ? fresh : connected)
}

export interface Solve {
  playerId: string
  elapsedMs: number
  at: number
}

export interface GuessTurn {
  performer: string
  answers: string[]
  startedAt: number
  limitMs: number
  /** In solve order. */
  solves: Solve[]
  /** Guess attempts per player (rate/abuse check and report). */
  attempts: Record<string, number>
}

export function startGuessTurn(
  performer: string,
  answers: readonly string[],
  now: number,
  limitMs: number,
): GuessTurn {
  return { performer, answers: [...answers], startedAt: now, limitMs, solves: [], attempts: {} }
}

export type GuessResult = 'correct' | 'close' | 'wrong' | 'ignored'

/** Max attempts per player and turn (spam guard on top of the room rate limit). */
export const MAX_ATTEMPTS = 60

/** Checks a guess privately. The performer and players who solved already are ignored. */
export function submitGuess(
  t: GuessTurn,
  playerId: string,
  raw: unknown,
  now: number,
): GuessResult {
  if (playerId === t.performer || t.solves.some((s) => s.playerId === playerId)) return 'ignored'
  if (now > t.startedAt + t.limitMs) return 'ignored'
  const attempts = (t.attempts[playerId] ?? 0) + 1
  if (attempts > MAX_ATTEMPTS) return 'ignored'
  t.attempts[playerId] = attempts
  const entry = cleanEntry(raw, GUESS_MAX_LENGTH)
  if (!entry) return 'ignored'
  if (isMatch(entry.text, t.answers)) {
    t.solves.push({ playerId, elapsedMs: Math.max(0, now - t.startedAt), at: now })
    return 'correct'
  }
  return isClose(entry.text, t.answers) ? 'close' : 'wrong'
}

/** All connected guessers solved (the performer does not guess). */
export function allSolved(t: GuessTurn, connected: readonly string[]): boolean {
  const guessers = connected.filter((id) => id !== t.performer)
  return guessers.length > 0 && guessers.every((id) => t.solves.some((s) => s.playerId === id))
}

/** Guessers: 1000 × (1 − elapsed / limit), at least 300. */
export function guesserPoints(elapsedMs: number, limitMs: number): number {
  const f = limitMs > 0 ? Math.min(1, Math.max(0, elapsedMs / limitMs)) : 0
  return Math.max(GUESS_MIN_POINTS, round10(1000 * (1 - f)))
}

/** Performer: +200 per correct guesser, at most 2000. */
export function performerPoints(solvers: number): number {
  return Math.min(PERFORMER_MAX_POINTS, PERFORMER_POINTS_PER_SOLVER * solvers)
}
