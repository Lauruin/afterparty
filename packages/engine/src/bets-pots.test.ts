import { describe, expect, it } from 'vitest'
import { bestScorers, betOutcome, type PotEntry, settlePots, splitAmount } from './bets-pots.ts'
import { createRng } from './rng.ts'

const e = (id: string, stake: number, inHand = true): PotEntry => ({ id, stake, in: inHand })

describe('settlePots', () => {
  it('gives a single pot to the best round score', () => {
    const r = settlePots([e('a', 100), e('b', 100), e('c', 100)], { a: 500, b: 900, c: 0 })
    expect(r.payouts).toEqual({ b: 300 })
    expect(r.pots).toEqual([{ amount: 300, eligible: ['a', 'b', 'c'], winners: ['b'] }])
  })

  it('builds side pots so a short stack only wins what it matched', () => {
    // a all-in with 50, b and c bet 200; a has the best score.
    const r = settlePots([e('a', 50), e('b', 200), e('c', 200)], { a: 900, b: 500, c: 100 })
    expect(r.pots).toEqual([
      { amount: 150, eligible: ['a', 'b', 'c'], winners: ['a'] },
      { amount: 300, eligible: ['b', 'c'], winners: ['b'] },
    ])
    expect(r.payouts).toEqual({ a: 150, b: 300 })
  })

  it('refunds the uncalled top of the biggest stake', () => {
    const r = settlePots([e('a', 100), e('b', 400)], { a: 900, b: 0 })
    expect(r.payouts).toEqual({ a: 200, b: 300 })
    expect(r.pots.at(-1)).toEqual({ amount: 300, eligible: ['b'], winners: ['b'] })
  })

  it('folded bets stay in the pot; a layer only folders reached goes back to them', () => {
    // f folded with 300 in, the only player still in staked 100.
    const r = settlePots([e('f', 300, false), e('w', 100)], { f: 2000, w: 0 })
    expect(r.pots).toEqual([
      { amount: 200, eligible: ['w'], winners: ['w'] },
      { amount: 200, eligible: [], winners: ['f'] },
    ])
    expect(r.payouts).toEqual({ w: 200, f: 200 })
  })

  it('splits ties, the remainder to the earliest in join order', () => {
    const r = settlePots([e('a', 50), e('b', 50), e('c', 51, false)], { a: 300, b: 300 })
    // layer 50: 150 to a and b; layer 51: 1 point only c reached → back to c.
    expect(r.payouts).toEqual({ a: 75, b: 75, c: 1 })
    const odd = settlePots([e('x', 0), e('b', 1), e('a', 1), e('c', 1, false)], { a: 5, b: 5 })
    expect(odd.payouts).toEqual({ b: 2, a: 1 })
  })

  it('treats a missing score as 0 and ignores zero stakes', () => {
    const r = settlePots([e('a', 0), e('b', 10), e('c', 10)], { c: -100 })
    expect(r.payouts).toEqual({ b: 20 })
    expect(settlePots([], {})).toEqual({ pots: [], payouts: {} })
    expect(settlePots([e('a', 0), e('b', 0)], {})).toEqual({ pots: [], payouts: {} })
  })

  it('a lone player still in collects the folded bets below their stake', () => {
    const r = settlePots([e('a', 40, false), e('b', 100)], { a: 999 })
    expect(r.payouts).toEqual({ b: 140 })
  })

  describe('properties over random tables', () => {
    const rng = createRng(69)
    const cases = Array.from({ length: 400 }, (_, n) => {
      const r = rng.fork(`case:${n}`)
      const size = r.int(1, 9)
      const entries = Array.from({ length: size }, (_, i) =>
        e(`p${i}`, r.pick([0, 0, 1, 5, 50, 99, 100, 250, r.int(0, 3000)]), r.next() < 0.7),
      )
      const scores = Object.fromEntries(
        entries.map((x) => [x.id, r.pick([0, 0, 100, 500, 500, r.int(-500, 3000)])]),
      )
      return { entries, scores }
    })

    it('conserves points: payouts sum to the stakes, nothing negative', () => {
      for (const { entries, scores } of cases) {
        const { payouts, pots } = settlePots(entries, scores)
        const staked = entries.reduce((s, x) => s + x.stake, 0)
        expect(Object.values(payouts).reduce((s, n) => s + n, 0)).toBe(staked)
        expect(pots.reduce((s, p) => s + p.amount, 0)).toBe(staked)
        for (const n of Object.values(payouts)) expect(n).toBeGreaterThan(0)
      }
    })

    it('nobody wins more from an opponent than they staked', () => {
      for (const { entries, scores } of cases) {
        const { payouts } = settlePots(entries, scores)
        for (const me of entries) {
          const gain = (payouts[me.id] ?? 0) - me.stake
          const cap = entries
            .filter((o) => o.id !== me.id)
            .reduce((s, o) => s + Math.min(o.stake, me.stake), 0)
          expect(gain).toBeLessThanOrEqual(cap)
        }
      }
    })

    it('only players still in gain; folded players at most get their own bet back', () => {
      for (const { entries, scores } of cases) {
        const { payouts } = settlePots(entries, scores)
        for (const x of entries) if (!x.in) expect(payouts[x.id] ?? 0).toBeLessThanOrEqual(x.stake)
      }
    })

    it('the best score among players still in never loses points', () => {
      for (const { entries, scores } of cases) {
        const inIds = entries.filter((x) => x.in && x.stake > 0).map((x) => x.id)
        if (inIds.length === 0) continue
        const { payouts } = settlePots(entries, scores)
        const top = bestScorers(inIds, scores)
        if (top.length !== 1) continue
        const id = top[0] as string
        const stake = entries.find((x) => x.id === id)?.stake ?? 0
        expect(payouts[id] ?? 0).toBeGreaterThanOrEqual(stake)
      }
    })
  })
})

describe('helpers', () => {
  it('bestScorers keeps all tied players in order', () => {
    expect(bestScorers(['a', 'b', 'c'], { a: 1, b: 3, c: 3 })).toEqual(['b', 'c'])
    expect(bestScorers(['a', 'b'], {})).toEqual(['a', 'b'])
  })
  it('splitAmount gives the remainder to the first', () => {
    expect(splitAmount(10, ['a', 'b', 'c'])).toEqual({ a: 4, b: 3, c: 3 })
    expect(splitAmount(0, ['a'])).toEqual({ a: 0 })
    expect(splitAmount(5, [])).toEqual({})
  })
  it('betOutcome', () => {
    expect(betOutcome(100, 300)).toBe('won')
    expect(betOutcome(100, 100)).toBe('even')
    expect(betOutcome(100, 40)).toBe('lost')
    expect(betOutcome(0, 0)).toBe('even')
  })
})
