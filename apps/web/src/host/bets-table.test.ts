import type { BetSeatView, BetsView } from '@afterparty/engine'
import { describe, expect, it } from 'vitest'
import { decided, seatPositions, seatState, tableLayout, tally } from './bets-table.ts'

const seat = (id: string, p: Partial<BetSeatView> = {}): BetSeatView => ({
  id,
  points: 1000,
  tier: null,
  stake: 0,
  folded: false,
  acted: false,
  ...p,
})
const view = (seats: BetSeatView[], step: BetsView['step'] = 'open'): BetsView => ({
  kind: 'bets',
  roundIndex: 1,
  modeId: 'pop-quiz',
  step,
  pot: seats.reduce((s, x) => s + x.stake, 0),
  high: null,
  seats,
})

describe('seatState / tally', () => {
  it('shows thinking, fold or the tier', () => {
    expect(seatState(seat('a'), 'open')).toBe('thinking')
    expect(seatState(seat('a', { folded: true, acted: true }), 'open')).toBe('fold')
    expect(seatState(seat('a', { tier: 25, stake: 250, acted: true }), 'open')).toBe(25)
    // call step: a seat below the top deciding again
    expect(seatState(seat('a', { tier: 10, stake: 100 }), 'call')).toBe('calling')
    expect(seatState(seat('a', { tier: 10, stake: 100, folded: true, acted: true }), 'call')).toBe(
      'fold',
    )
  })
  it('counts a seat deciding on a call as thinking', () => {
    const v = view(
      [seat('a', { tier: 10, stake: 100 }), seat('b', { tier: 50, acted: true })],
      'call',
    )
    expect(tally(v)).toEqual({ thinking: 1, fold: 0, tiers: { 10: 0, 25: 0, 50: 1, 100: 0 } })
  })
  it('counts every seat once', () => {
    const v = view([
      seat('a'),
      seat('b', { folded: true, acted: true }),
      seat('c', { tier: 100, stake: 1000, acted: true }),
      seat('d', { tier: 100, stake: 50, acted: true }),
    ])
    expect(tally(v)).toEqual({ thinking: 1, fold: 1, tiers: { 10: 0, 25: 0, 50: 0, 100: 2 } })
    expect(decided(v)).toEqual({ ready: 3, total: 4 })
  })
})

describe('tableLayout', () => {
  it('seats everyone when they fit', () => {
    const v = view(Array.from({ length: 12 }, (_, i) => seat(`p${i}`)))
    expect(tableLayout(v)).toMatchObject({ hidden: 0, crowded: false })
    expect(tableLayout(v).seats).toHaveLength(12)
  })
  it('keeps the biggest stakes in join order when crowded (40 players)', () => {
    const seats = Array.from({ length: 40 }, (_, i) =>
      seat(`p${i}`, { stake: i % 5 === 0 ? 500 - i : 0 }),
    )
    const l = tableLayout(view(seats))
    expect(l.crowded).toBe(true)
    expect(l.seats).toHaveLength(11)
    expect(l.hidden).toBe(29)
    // 8 seats staked (p0, p5 … p35), then the earliest zero stakes fill up
    expect(l.seats.map((s) => s.id)).toEqual([
      'p0',
      'p1',
      'p2',
      'p3',
      'p5',
      'p10',
      'p15',
      'p20',
      'p25',
      'p30',
      'p35',
    ])
  })
})

describe('seatPositions', () => {
  it('starts at the bottom centre and spreads around the ellipse', () => {
    const p = seatPositions(4, 100, 50, 80, 40)
    expect(p).toEqual([
      { x: 100, y: 90 },
      { x: 20, y: 50 },
      { x: 100, y: 10 },
      { x: 180, y: 50 },
    ])
    expect(seatPositions(0, 0, 0, 1, 1)).toEqual([])
  })
})
