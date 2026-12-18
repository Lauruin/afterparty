import {
  type BetStep,
  type BetTable,
  type BetTier,
  canOpenBets,
  isBetsRound,
  type PotEntry,
  type SidePot,
  seatStake,
  settlePots,
} from '@afterparty/engine'

/**
 * High Stakes bets between the round intro and the round (T6.7, D69, D76): pure rules, so the
 * round runner and its tests share them. Table, call step and pot split live in the engine.
 */

/** Longest open step at timeScale 1; ends early once every connected player decided. */
export const BETS_OPEN_MS = 10_000
/** Longest call step at timeScale 1. */
export const BETS_CALL_MS = 8_000

export function betsStepMs(
  step: BetStep,
  timeScale: number,
  base = { open: BETS_OPEN_MS, call: BETS_CALL_MS },
): number {
  return Math.max(0, Math.round(base[step] * timeScale))
}

/**
 * Every bet resends the whole table to every client (D78), so bets in quick succession are
 * coalesced into at most one table update per this many ms.
 */
export const BETS_PUBLISH_GAP_MS = 250

/** How long to hold a table update published at `now` when the last one went out at `lastAt`. */
export function publishDelay(lastAt: number, now: number, gapMs = BETS_PUBLISH_GAP_MS): number {
  return Math.max(0, lastAt + gapMs - now)
}

export interface BetsPlayer {
  id: string
  connected: boolean
  score: number
}

/** Bets open for an eligible round when the setting is on and ≥ 2 connected players have points. */
export function shouldOpenBets(
  enabled: boolean,
  modeId: string,
  teams: boolean,
  players: readonly BetsPlayer[],
): boolean {
  return (
    enabled &&
    isBetsRound(modeId, teams) &&
    canOpenBets(players.filter((p) => p.connected).map((p) => p.score))
  )
}

/** Stakes to deduct when the bets lock, by player id (0 stakes omitted). */
export function lockedStakes(table: BetTable): Record<string, number> {
  const out: Record<string, number> = {}
  for (const s of table.seats) {
    const stake = seatStake(s)
    if (stake > 0) out[s.id] = stake
  }
  return out
}

/** Pot entries in join order; a player no longer in the room (kicked) counts as folded. */
export function potEntries(table: BetTable, present: (id: string) => boolean): PotEntry[] {
  return table.seats.map((s) => ({ id: s.id, stake: seatStake(s), in: !s.folded && present(s.id) }))
}

/** Per player in the results view: what they staked and got back. */
export type PotResults = Record<string, { stake: number; payout: number }>

/** One round's bets in the session JSON. */
export interface BetLogEntry {
  roundIndex: number
  modeId: string
  seats: {
    playerId: string
    points: number
    tier: BetTier | null
    stake: number
    folded: boolean
  }[]
  pots: SidePot[]
  payouts: Record<string, number>
}

/** Splits the pot after the round: payouts, the results-view lines and the session log entry. */
export function settleBets(
  table: BetTable,
  roundIndex: number,
  modeId: string,
  /** Unclamped round points per player (D78; a score clamped at 0 must not win the pot). */
  roundScores: Readonly<Record<string, number>>,
  present: (id: string) => boolean,
): { payouts: Record<string, number>; results: PotResults; log: BetLogEntry } {
  const { pots, payouts } = settlePots(potEntries(table, present), roundScores)
  const results: PotResults = {}
  for (const s of table.seats) {
    const stake = seatStake(s)
    if (stake > 0) results[s.id] = { stake, payout: payouts[s.id] ?? 0 }
  }
  return {
    payouts,
    results,
    log: {
      roundIndex,
      modeId,
      seats: table.seats.map((s) => ({
        playerId: s.id,
        points: s.points,
        tier: s.tier,
        stake: seatStake(s),
        folded: s.folded,
      })),
      pots,
      payouts,
    },
  }
}
