import { xpForSession } from '@afterparty/theme/progress'
import { describe, expect, it } from 'vitest'
import { accountAwards } from './award.ts'

describe('accountAwards', () => {
  const seats = [
    { playerId: 'p1', score: 3000, accountId: 'a1' },
    { playerId: 'p2', score: 2000, accountId: null },
    { playerId: 'p3', score: 1000, accountId: 'a2' },
    { playerId: 'p4', score: 2500, accountId: 'a2' },
  ]

  it('awards logged-in players by their rank in the whole room, guests get nothing', () => {
    const awards = accountAwards(seats, 5)
    expect([...awards.keys()].sort()).toEqual(['a1', 'a2'])
    expect(awards.get('a1')).toBe(xpForSession({ rounds: 5, score: 3000, rank: 1, players: 4 }))
  })

  it('awards an account in two seats once, for the better seat', () => {
    expect(accountAwards(seats, 5).get('a2')).toBe(
      xpForSession({ rounds: 5, score: 2500, rank: 2, players: 4 }),
    )
  })

  it('gives 0 XP when no round was played', () => {
    expect(accountAwards(seats, 0).get('a1')).toBe(0)
  })
})
