import { describe, expect, it } from 'vitest'
import { parsePotResults, potLine, potWinners } from './pot-results.ts'

describe('pot results', () => {
  it('parses valid entries and drops the rest', () => {
    expect(parsePotResults(undefined)).toEqual({})
    expect(parsePotResults('x')).toEqual({})
    expect(
      parsePotResults({
        a: { stake: 100, payout: 300 },
        b: { stake: -1, payout: 0 },
        c: { stake: 1.5, payout: 0 },
        d: null,
      }),
    ).toEqual({ a: { stake: 100, payout: 300 } })
  })

  it('turns stake and payout into a line', () => {
    expect(potLine('a', { stake: 100, payout: 300 })).toEqual({
      id: 'a',
      outcome: 'won',
      points: 300,
    })
    expect(potLine('a', { stake: 100, payout: 100 })).toEqual({
      id: 'a',
      outcome: 'even',
      points: 100,
    })
    expect(potLine('a', { stake: 100, payout: 30 })).toEqual({
      id: 'a',
      outcome: 'lost',
      points: 70,
    })
  })

  it('lists the winners, biggest payout first', () => {
    expect(
      potWinners({
        a: { stake: 100, payout: 150 },
        b: { stake: 100, payout: 0 },
        c: { stake: 400, payout: 900 },
        d: { stake: 50, payout: 50 },
      }).map((l) => l.id),
    ).toEqual(['c', 'a'])
    expect(potWinners({})).toEqual([])
  })
})
