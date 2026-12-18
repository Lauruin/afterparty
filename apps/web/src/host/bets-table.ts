import type { BetSeatView, BetsView, BetTier } from '@afterparty/engine'

/**
 * Layout of the host's poker table (T6.7): pure, so it is tested without a browser. Up to
 * `MAX_TABLE_SEATS` players sit around the table; with more, the biggest stakes sit there and
 * a tally row counts everyone (40 players stay readable at 1280×720).
 */

export const MAX_TABLE_SEATS = 12

export type SeatState = 'thinking' | 'calling' | 'fold' | BetTier

/** What a seat shows: still deciding, deciding on a call (bet so far stays visible), folded or its tier. */
export function seatState(seat: BetSeatView, step: BetsView['step']): SeatState {
  if (seat.folded) return 'fold'
  if (seat.tier === null) return 'thinking'
  return step === 'call' && !seat.acted ? 'calling' : seat.tier
}

export interface TableTally {
  thinking: number
  fold: number
  tiers: Record<BetTier, number>
}

export function tally(view: BetsView): TableTally {
  const t: TableTally = { thinking: 0, fold: 0, tiers: { 10: 0, 25: 0, 50: 0, 100: 0 } }
  for (const s of view.seats) {
    const st = seatState(s, view.step)
    if (st === 'thinking' || st === 'calling') t.thinking++
    else if (st === 'fold') t.fold++
    else t.tiers[st]++
  }
  return t
}

export interface TableLayout {
  /** Seats drawn around the table, in join order. */
  seats: BetSeatView[]
  /** Players not drawn (counted in the tally only). */
  hidden: number
  /** Show the tally row (crowded table). */
  crowded: boolean
}

/** All seats when they fit; otherwise the biggest stakes (ties: join order), in join order. */
export function tableLayout(view: BetsView, max = MAX_TABLE_SEATS): TableLayout {
  if (view.seats.length <= max) return { seats: view.seats, hidden: 0, crowded: false }
  const keep = new Set(
    view.seats
      .map((s, i) => ({ s, i }))
      .sort((x, y) => y.s.stake - x.s.stake || x.i - y.i)
      .slice(0, max - 1)
      .map((x) => x.s.id),
  )
  const seats = view.seats.filter((s) => keep.has(s.id))
  return { seats, hidden: view.seats.length - seats.length, crowded: true }
}

/** "N of M decided" over the seats (the host's progress line). */
export function decided(view: BetsView): { ready: number; total: number } {
  return { ready: view.seats.filter((s) => s.acted).length, total: view.seats.length }
}

/**
 * Seat centres on an ellipse around the table, starting at the bottom centre and going
 * clockwise; `slots` reserves room for a "+N more" seat.
 */
export function seatPositions(
  slots: number,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
): { x: number; y: number }[] {
  return Array.from({ length: slots }, (_, i) => {
    const a = Math.PI / 2 + (2 * Math.PI * i) / Math.max(1, slots)
    return { x: Math.round(cx + rx * Math.cos(a)), y: Math.round(cy + ry * Math.sin(a)) }
  })
}
