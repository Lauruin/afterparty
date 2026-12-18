import { describe, expect, it } from 'vitest'
import {
  answerCall,
  type BetTable,
  betTiers,
  canOpenBets,
  highestTier,
  isBetsRound,
  isBetTier,
  lockStep,
  mustCall,
  openTable,
  placeBet,
  potTotal,
  removeSeat,
  seatStake,
  stakeFor,
  startCall,
  stepDone,
} from './bets.ts'

const seat = (t: BetTable, id: string) => {
  const s = t.seats.find((x) => x.id === id)
  if (!s) throw new Error(`no seat ${id}`)
  return s
}

describe('stakeFor / betTiers', () => {
  it('floors the share of the own points', () => {
    expect(stakeFor(1234, 10)).toBe(123)
    expect(stakeFor(1234, 25)).toBe(308)
    expect(stakeFor(1234, 50)).toBe(617)
    expect(stakeFor(1234, 100)).toBe(1234)
    expect(stakeFor(1234.9, 100)).toBe(1234)
  })
  it('is 0 for no, negative or invalid points', () => {
    expect(stakeFor(0, 100)).toBe(0)
    expect(stakeFor(-50, 50)).toBe(0)
    expect(stakeFor(Number.NaN, 10)).toBe(0)
    expect(stakeFor(Number.POSITIVE_INFINITY, 10)).toBe(0)
  })
  it('offers only tiers worth at least 1 point', () => {
    expect(betTiers(1000)).toEqual([10, 25, 50, 100])
    expect(betTiers(3)).toEqual([50, 100])
    expect(betTiers(1)).toEqual([100])
    expect(betTiers(0)).toEqual([])
  })
  it('isBetTier', () => {
    expect(isBetTier(25)).toBe(true)
    expect(isBetTier(30)).toBe(false)
    expect(isBetTier('25')).toBe(false)
  })
})

describe('isBetsRound / canOpenBets', () => {
  it('allows player-vs-player modes only', () => {
    expect(isBetsRound('pop-quiz', false)).toBe(true)
    expect(isBetsRound('fake-out', false)).toBe(true)
    expect(isBetsRound('label-it', false)).toBe(true)
    expect(isBetsRound('boss-battle', false)).toBe(false) // coop
    expect(isBetsRound('piece-together', false)).toBe(false) // breather
    expect(isBetsRound('where-do-you-stand', false)).toBe(false)
    expect(isBetsRound('pop-quiz', true)).toBe(false) // team round
    expect(isBetsRound('no-such-mode', false)).toBe(false)
  })
  it('checks a passed catalogue', () => {
    expect(isBetsRound('x', false, [{ id: 'x', category: 'speed' }])).toBe(true)
    expect(isBetsRound('x', false, [{ id: 'x', category: 'coop' }])).toBe(false)
  })
  it('needs two players with points', () => {
    expect(canOpenBets([])).toBe(false)
    expect(canOpenBets([500, 0, 0])).toBe(false)
    expect(canOpenBets([500, 1])).toBe(true)
  })
})

describe('the bet table', () => {
  const table = () =>
    openTable([
      { id: 'a', points: 1000 },
      { id: 'zero', points: 0 },
      { id: 'b', points: 400 },
      { id: 'c', points: 2000 },
    ])

  it('seats players with points in the given order', () => {
    const t = table()
    expect(t.step).toBe('open')
    expect(t.seats.map((s) => s.id)).toEqual(['a', 'b', 'c'])
    expect(t.seats.every((s) => s.tier === null && !s.folded && !s.acted)).toBe(true)
  })

  it('takes one open choice per player and refuses the rest', () => {
    const t = table()
    expect(placeBet(t, 'a', 25)).toBe(true)
    expect(placeBet(t, 'a', 100)).toBe(false) // final
    expect(placeBet(t, 'zero', 10)).toBe(false) // not seated
    expect(answerCall(t, 'b', 'call')).toBe(false) // wrong step
    expect(placeBet(t, 'b', 'fold')).toBe(true)
    expect(seat(t, 'a')).toMatchObject({ tier: 25, acted: true, folded: false })
    expect(seat(t, 'b')).toMatchObject({ tier: null, acted: true, folded: true })
  })

  it('refuses a tier worth 0 points', () => {
    const t = openTable([
      { id: 'a', points: 3 },
      { id: 'b', points: 9 },
    ])
    expect(placeBet(t, 'a', 10)).toBe(false)
    expect(placeBet(t, 'a', 50)).toBe(true)
  })

  it('runs the call step: lower tiers call or fold, no answer = fold', () => {
    const t = table()
    placeBet(t, 'a', 10)
    placeBet(t, 'c', 50)
    // b never answers: folds with nothing in
    expect(startCall(t)).toBe(true)
    expect(t.step).toBe('call')
    expect(highestTier(t)).toBe(50)
    expect(seat(t, 'b')).toMatchObject({ folded: true, tier: null })
    expect(seat(t, 'c').acted).toBe(true) // at the top: nothing to decide
    expect(seat(t, 'a').acted).toBe(false)
    expect(stepDone(t, () => true)).toBe(false)
    expect(stepDone(t, (id) => id !== 'a')).toBe(true) // a is offline
    expect(answerCall(t, 'a', 'call')).toBe(true)
    expect(answerCall(t, 'a', 'fold')).toBe(false)
    expect(seat(t, 'a')).toMatchObject({ tier: 50, folded: false })
    expect(seatStake(seat(t, 'a'))).toBe(500)
    expect(potTotal(t)).toBe(1500)
  })

  it('a fold in the call step keeps the open bet in the pot', () => {
    const t = table()
    placeBet(t, 'a', 10)
    placeBet(t, 'b', 100)
    placeBet(t, 'c', 10)
    startCall(t)
    expect(answerCall(t, 'a', 'fold')).toBe(true)
    lockStep(t) // c did not answer
    expect(seat(t, 'c')).toMatchObject({ folded: true, tier: 10 })
    expect(potTotal(t)).toBe(100 + 400 + 200)
    expect(highestTier(t)).toBe(100)
  })

  it('skips the call step when nobody is below the top tier', () => {
    const same = table()
    placeBet(same, 'a', 25)
    placeBet(same, 'b', 25)
    placeBet(same, 'c', 'fold')
    expect(startCall(same)).toBe(false)
    const allFold = table()
    expect(startCall(allFold)).toBe(false)
    expect(highestTier(allFold)).toBeNull()
    expect(allFold.seats.every((s) => s.folded)).toBe(true)
  })

  it('removeSeat: a kicked seat leaves the pot before the lock (D78)', () => {
    const t = table()
    placeBet(t, 'a', 10)
    placeBet(t, 'c', 50)
    expect(removeSeat(t, 'c')).toBe(true)
    expect(removeSeat(t, 'c')).toBe(false)
    expect(removeSeat(t, 'zero')).toBe(false)
    expect(t.seats.map((s) => s.id)).toEqual(['a', 'b'])
    expect(potTotal(t)).toBe(100)
    expect(highestTier(t)).toBe(10)
  })

  it('removeSeat in the call step: seats that only had to call the leaver are done', () => {
    const t = table()
    placeBet(t, 'a', 10)
    placeBet(t, 'b', 25)
    placeBet(t, 'c', 50)
    startCall(t)
    expect(t.seats.filter((s) => !s.acted).map((s) => s.id)).toEqual(['a', 'b'])
    removeSeat(t, 'c')
    expect(highestTier(t)).toBe(25)
    expect(seat(t, 'b').acted).toBe(true) // now at the top
    expect(seat(t, 'a').acted).toBe(false) // still below b
    removeSeat(t, 'b')
    expect(seat(t, 'a').acted).toBe(true)
    expect(stepDone(t, () => true)).toBe(true)
  })

  it('mustCall', () => {
    const s = { id: 'x', points: 100, tier: 10 as const, folded: false, acted: false }
    expect(mustCall(s, 50)).toBe(true)
    expect(mustCall(s, 10)).toBe(false)
    expect(mustCall({ ...s, folded: true }, 50)).toBe(false)
    expect(mustCall({ ...s, tier: null }, 50)).toBe(false)
    expect(mustCall(s, null)).toBe(false)
  })
})
