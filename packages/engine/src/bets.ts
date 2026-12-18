import { MODE_CATALOGUE } from './director/catalogue.ts'

/**
 * High Stakes bets (T6.7, D69, D76). All pure. Before a player-vs-player round every player
 * with points picks fold or a tier (a share of their own points). In the call step players
 * below the highest tier call (move up to it) or fold. Stakes leave the score when the bets
 * lock; `bets-pots.ts` splits the pot after the round.
 */

/** Tiers in percent of the player's own points; 100 = all-in. */
export const BET_TIERS = [10, 25, 50, 100] as const
export type BetTier = (typeof BET_TIERS)[number]

export function isBetTier(v: unknown): v is BetTier {
  return (BET_TIERS as readonly unknown[]).includes(v)
}

/** The stake of a tier: floor(points × tier / 100); 0 for no or invalid points. */
export function stakeFor(points: number, tier: BetTier): number {
  if (!Number.isFinite(points) || points <= 0) return 0
  return Math.floor((Math.floor(points) * tier) / 100)
}

/** Tiers worth at least 1 point with this many points (a 0-point stake is not offered). */
export function betTiers(points: number): BetTier[] {
  return BET_TIERS.filter((t) => stakeFor(points, t) > 0)
}

// --- eligibility --------------------------------------------------------------------------------

/** Categories that are not player-vs-player (D69). */
const NO_BET_CATEGORIES: readonly string[] = ['coop', 'breather']
/** Modes without a winner even outside those categories (D69). */
const NO_BET_MODES: readonly string[] = ['where-do-you-stand']

/** A round can have bets: a known player-vs-player mode, not a team round. */
export function isBetsRound(
  modeId: string,
  teams: boolean,
  catalogue: readonly { id: string; category: string }[] = MODE_CATALOGUE,
): boolean {
  if (teams || NO_BET_MODES.includes(modeId)) return false
  const mode = catalogue.find((m) => m.id === modeId)
  return mode !== undefined && !NO_BET_CATEGORIES.includes(mode.category)
}

/** Bets need at least two players who can stake something. */
export const MIN_BETTORS = 2

export function canOpenBets(points: readonly number[]): boolean {
  return points.filter((p) => betTiers(p).length > 0).length >= MIN_BETTORS
}

// --- the table ----------------------------------------------------------------------------------

export type BetStep = 'open' | 'call'

export interface BetSeat {
  id: string
  /** Points when the bets opened; every stake is a share of these. */
  points: number
  /** Current tier; null = no bet (folded in the open step, or not chosen yet). */
  tier: BetTier | null
  folded: boolean
  /** Decided in the current step (or has nothing to decide in it). */
  acted: boolean
}

export interface BetTable {
  step: BetStep
  /** In join order (ties in the pot go to the earliest). */
  seats: BetSeat[]
}

/** Seats every player who can stake at least 1 point, in the given (join) order. */
export function openTable(players: readonly { id: string; points: number }[]): BetTable {
  return {
    step: 'open',
    seats: players
      .filter((p) => betTiers(p.points).length > 0)
      .map((p) => ({
        id: p.id,
        points: Math.floor(p.points),
        tier: null,
        folded: false,
        acted: false,
      })),
  }
}

export type OpenChoice = BetTier | 'fold'
export type CallChoice = 'call' | 'fold'

function seatToAct(table: BetTable, id: string, step: BetStep): BetSeat | null {
  if (table.step !== step) return null
  const seat = table.seats.find((s) => s.id === id)
  return seat && !seat.acted ? seat : null
}

/** Open step: fold or a tier worth ≥ 1 point. One choice, final. False when refused. */
export function placeBet(table: BetTable, id: string, choice: OpenChoice): boolean {
  const seat = seatToAct(table, id, 'open')
  if (!seat) return false
  if (choice === 'fold') {
    seat.folded = true
  } else {
    if (!betTiers(seat.points).includes(choice)) return false
    seat.tier = choice
  }
  seat.acted = true
  return true
}

/** The highest tier among players still in; null when everyone folded. */
export function highestTier(table: BetTable): BetTier | null {
  let high: BetTier | null = null
  for (const s of table.seats)
    if (!s.folded && s.tier !== null && (high === null || s.tier > high)) high = s.tier
  return high
}

/** Must this seat call or fold in the call step? */
export function mustCall(seat: BetSeat, high: BetTier | null): boolean {
  return !seat.folded && seat.tier !== null && high !== null && seat.tier < high
}

/** No answer = fold (D69): every seat that has not acted folds; its bet so far stays in. */
export function lockStep(table: BetTable): void {
  for (const s of table.seats) {
    if (s.acted) continue
    s.folded = true
    s.acted = true
  }
}

/**
 * Locks the open step and starts the call step. Returns false when nobody has to call (all
 * still in share one tier, or fewer than one is in): the bets can lock right away.
 */
export function startCall(table: BetTable): boolean {
  lockStep(table)
  table.step = 'call'
  const high = highestTier(table)
  for (const s of table.seats) s.acted = !mustCall(s, high)
  return table.seats.some((s) => !s.acted)
}

/** Call step: call (move up to the highest tier) or fold. False when refused. */
export function answerCall(table: BetTable, id: string, choice: CallChoice): boolean {
  const seat = seatToAct(table, id, 'call')
  const high = highestTier(table)
  if (!seat || high === null) return false
  if (choice === 'call') seat.tier = high
  else seat.folded = true
  seat.acted = true
  return true
}

/**
 * A kicked player leaves the table before the lock (D78): nothing was taken from their score,
 * so their bet leaves the pot too. In the call step, seats that only had to call up to them
 * are done. False when they had no seat.
 */
export function removeSeat(table: BetTable, id: string): boolean {
  const i = table.seats.findIndex((s) => s.id === id)
  if (i < 0) return false
  table.seats.splice(i, 1)
  if (table.step === 'call') {
    const high = highestTier(table)
    for (const s of table.seats) if (!s.acted && !mustCall(s, high)) s.acted = true
  }
  return true
}

/** Everyone who is connected has acted (the step may end early). */
export function stepDone(table: BetTable, isConnected: (id: string) => boolean): boolean {
  return table.seats.every((s) => s.acted || !isConnected(s.id))
}

/** What this seat has in the pot: its tier's share of its points (folded bets stay in). */
export function seatStake(seat: BetSeat): number {
  return seat.tier === null ? 0 : stakeFor(seat.points, seat.tier)
}

export function potTotal(table: BetTable): number {
  return table.seats.reduce((sum, s) => sum + seatStake(s), 0)
}
