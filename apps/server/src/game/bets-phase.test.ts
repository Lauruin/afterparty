import { answerCall, openTable, placeBet, startCall } from '@afterparty/engine'
import { describe, expect, it } from 'vitest'
import {
  BETS_CALL_MS,
  BETS_OPEN_MS,
  BETS_PUBLISH_GAP_MS,
  type BetsPlayer,
  betsStepMs,
  lockedStakes,
  potEntries,
  publishDelay,
  settleBets,
  shouldOpenBets,
} from './bets-phase.ts'

const p = (id: string, score: number, connected = true): BetsPlayer => ({ id, score, connected })

function table() {
  const t = openTable([
    { id: 'a', points: 1000 },
    { id: 'b', points: 200 },
    { id: 'c', points: 4000 },
  ])
  placeBet(t, 'a', 10) // 100
  placeBet(t, 'b', 100) // 200, all-in
  placeBet(t, 'c', 25) // 1000
  startCall(t) // b's all-in is the top tier
  answerCall(t, 'a', 'fold') // folds; the 100 stay in the pot
  answerCall(t, 'c', 'call') // 100 % of 4000
  return t
}

describe('bets phase', () => {
  it('publishDelay holds an update until the gap since the last one passed', () => {
    expect(publishDelay(Number.NEGATIVE_INFINITY, 0)).toBe(0)
    expect(publishDelay(1000, 1000)).toBe(BETS_PUBLISH_GAP_MS)
    expect(publishDelay(1000, 1100, 250)).toBe(150)
    expect(publishDelay(1000, 1250, 250)).toBe(0)
    expect(publishDelay(1000, 5000, 250)).toBe(0)
  })

  it('scales both steps with the time scale', () => {
    expect(betsStepMs('open', 1)).toBe(BETS_OPEN_MS)
    expect(betsStepMs('call', 1)).toBe(BETS_CALL_MS)
    expect(betsStepMs('open', 1.5)).toBe(15_000)
    expect(betsStepMs('call', 0.75)).toBe(6_000)
    expect(betsStepMs('open', 2, { open: 50, call: 10 })).toBe(100)
    expect(betsStepMs('call', -1)).toBe(0)
  })

  it('opens for eligible rounds with two connected players who have points', () => {
    const two = [p('a', 100), p('b', 5)]
    expect(shouldOpenBets(true, 'pop-quiz', false, two)).toBe(true)
    expect(shouldOpenBets(false, 'pop-quiz', false, two)).toBe(false)
    expect(shouldOpenBets(true, 'boss-battle', false, two)).toBe(false)
    expect(shouldOpenBets(true, 'pop-quiz', true, two)).toBe(false)
    expect(shouldOpenBets(true, 'pop-quiz', false, [p('a', 100), p('b', 0)])).toBe(false)
    expect(shouldOpenBets(true, 'pop-quiz', false, [p('a', 100), p('b', 50, false)])).toBe(false)
  })

  it('deducts the locked stakes, folded bets included', () => {
    expect(lockedStakes(table())).toEqual({ a: 100, b: 200, c: 4000 })
  })

  it('treats players who left the room as folded', () => {
    const t = table()
    expect(potEntries(t, (id) => id !== 'b')).toEqual([
      { id: 'a', stake: 100, in: false },
      { id: 'b', stake: 200, in: false },
      { id: 'c', stake: 4000, in: true },
    ])
  })

  it('settles: payouts, results lines and the session log entry', () => {
    const t = openTable([
      { id: 'a', points: 1000 },
      { id: 'b', points: 400 },
      { id: 'z', points: 300 },
    ])
    placeBet(t, 'a', 50) // 500
    placeBet(t, 'b', 100) // 400
    placeBet(t, 'z', 'fold')
    startCall(t)
    answerCall(t, 'a', 'call') // a → 100 % = 1000
    const r = settleBets(t, 2, 'pop-quiz', { a: 300, b: 900 }, () => true)
    // b wins the 800 both reached; a's uncalled 600 goes back to a.
    expect(r.payouts).toEqual({ b: 800, a: 600 })
    expect(r.results).toEqual({ a: { stake: 1000, payout: 600 }, b: { stake: 400, payout: 800 } })
    expect(r.log).toMatchObject({
      roundIndex: 2,
      modeId: 'pop-quiz',
      seats: [
        { playerId: 'a', points: 1000, tier: 100, stake: 1000, folded: false },
        { playerId: 'b', points: 400, tier: 100, stake: 400, folded: false },
        { playerId: 'z', points: 300, tier: null, stake: 0, folded: true },
      ],
      payouts: { b: 800, a: 600 },
    })
    expect(r.log.pots).toHaveLength(2)
  })
})
