import { type SessionResult, sessionResults, xpForSession } from '@afterparty/theme/progress'

export interface Seat {
  playerId: string
  score: number
  /** The account the player was logged in with when joining; null = guest. */
  accountId: string | null
}

/**
 * XP per account for a finished session (T7.15, D91). Guests get nothing here (their phone keeps
 * the device profile). An account that sat in two seats (two phones) is awarded once, for its
 * better result.
 */
export function accountAwards(seats: readonly Seat[], rounds: number): Map<string, number> {
  const results = sessionResults(
    seats.map((s) => ({ id: s.playerId, score: s.score })),
    rounds,
  )
  const best = new Map<string, SessionResult>()
  for (const seat of seats) {
    const r = results.get(seat.playerId)
    if (!seat.accountId || !r) continue
    const prev = best.get(seat.accountId)
    if (!prev || r.rank < prev.rank) best.set(seat.accountId, r)
  }
  return new Map([...best].map(([id, r]) => [id, xpForSession(r)]))
}
