import { type BetOutcome, betOutcome } from '@afterparty/engine'

/**
 * The High Stakes part of the round-results view (T6.7): `pot` = stake and payout per player
 * (server: `apps/server/src/game/bets-phase.ts`). Pure helpers for the host and phone lines.
 */

export type PotResults = Record<string, { stake: number; payout: number }>

function amount(v: unknown): number | null {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : null
}

/** The `pot` field of a parsed results view; {} when missing or invalid. */
export function parsePotResults(v: unknown): PotResults {
  if (!v || typeof v !== 'object') return {}
  const out: PotResults = {}
  for (const [id, x] of Object.entries(v as Record<string, unknown>)) {
    const r = (x ?? {}) as Record<string, unknown>
    const stake = amount(r.stake)
    const payout = amount(r.payout)
    if (stake !== null && payout !== null) out[id] = { stake, payout }
  }
  return out
}

export interface PotLine {
  id: string
  outcome: BetOutcome
  /** won/even: the payout; lost: what was lost (stake − payout). */
  points: number
}

export function potLine(id: string, r: { stake: number; payout: number }): PotLine {
  const outcome = betOutcome(r.stake, r.payout)
  return { id, outcome, points: outcome === 'lost' ? r.stake - r.payout : r.payout }
}

/** Host line: the players who won the pot, biggest payout first (ties: given order). */
export function potWinners(pot: PotResults): PotLine[] {
  return Object.entries(pot)
    .map(([id, r]) => potLine(id, r))
    .filter((l) => l.outcome === 'won')
    .sort((a, b) => b.points - a.points)
}
