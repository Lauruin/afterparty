import {
  type BetStep,
  type BetTable,
  type BetTier,
  betTiers,
  highestTier,
  isBetTier,
  potTotal,
  seatStake,
  stakeFor,
} from './bets.ts'
import { countOf } from './phase-views.ts'
import type { Rng } from './rng.ts'

/**
 * High Stakes views (T6.7, D69). Bets are public (poker style), so the whole table goes into
 * the synced `modeView`; phones and bots derive their own prompt from it.
 */

export interface BetSeatView {
  id: string
  points: number
  tier: BetTier | null
  stake: number
  folded: boolean
  acted: boolean
}

export interface BetsView {
  kind: 'bets'
  roundIndex: number
  modeId: string
  step: BetStep
  pot: number
  /** Highest tier still in (what the call step asks for). */
  high: BetTier | null
  seats: BetSeatView[]
}

export function betsView(table: BetTable, roundIndex: number, modeId: string): BetsView {
  return {
    kind: 'bets',
    roundIndex,
    modeId,
    step: table.step,
    pot: potTotal(table),
    high: highestTier(table),
    seats: table.seats.map((s) => ({
      id: s.id,
      points: s.points,
      tier: s.tier,
      stake: seatStake(s),
      folded: s.folded,
      acted: s.acted,
    })),
  }
}

/** Validates a parsed `modeView` as a bets view; null for anything else. */
export function parseBetsView(data: unknown): BetsView | null {
  if (!data || typeof data !== 'object') return null
  const d = data as Record<string, unknown>
  if (d.kind !== 'bets' || (d.step !== 'open' && d.step !== 'call')) return null
  if (typeof d.modeId !== 'string' || !Array.isArray(d.seats)) return null
  const seats = d.seats.flatMap((x: unknown): BetSeatView[] => {
    const s = (x ?? {}) as Record<string, unknown>
    if (typeof s.id !== 'string') return []
    return [
      {
        id: s.id,
        points: countOf(s.points),
        tier: isBetTier(s.tier) ? s.tier : null,
        stake: countOf(s.stake),
        folded: s.folded === true,
        acted: s.acted === true,
      },
    ]
  })
  return {
    kind: 'bets',
    roundIndex: countOf(d.roundIndex),
    modeId: d.modeId,
    step: d.step,
    pot: countOf(d.pot),
    high: isBetTier(d.high) ? d.high : null,
    seats,
  }
}

/** What one phone should show in the bets phase. */
export type BetPrompt =
  /** Not at the table (no points, or joined after the bets opened). */
  | { kind: 'out' }
  /** Open step: fold or one of these tiers (with the stake each costs). */
  | { kind: 'open'; options: { tier: BetTier; stake: number }[] }
  /** Call step: move up to `tier` (stake `total`, `extra` more than now) or fold. */
  | { kind: 'call'; tier: BetTier; total: number; extra: number; stake: number }
  /** Decided; waiting for the others. */
  | { kind: 'waiting'; folded: boolean; tier: BetTier | null; stake: number }

export function betPrompt(view: BetsView, playerId: string): BetPrompt {
  const seat = view.seats.find((s) => s.id === playerId)
  if (!seat) return { kind: 'out' }
  if (!seat.acted && view.step === 'open')
    return {
      kind: 'open',
      options: betTiers(seat.points).map((tier) => ({ tier, stake: stakeFor(seat.points, tier) })),
    }
  if (!seat.acted && view.step === 'call' && view.high !== null) {
    const total = stakeFor(seat.points, view.high)
    return { kind: 'call', tier: view.high, total, extra: total - seat.stake, stake: seat.stake }
  }
  return { kind: 'waiting', folded: seat.folded, tier: seat.tier, stake: seat.stake }
}

/** Bets the bot sends for a prompt: open = fold or any tier with equal chance; call = 50/50. */
export function botBetChoice(rng: Rng, prompt: BetPrompt): BetTier | 'fold' | 'call' | null {
  if (prompt.kind === 'open')
    return rng.pick(['fold' as const, ...prompt.options.map((o) => o.tier)])
  if (prompt.kind === 'call') return rng.pick(['call', 'fold'] as const)
  return null
}
