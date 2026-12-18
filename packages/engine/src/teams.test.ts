import { describe, expect, it } from 'vitest'
import { createRng } from './rng.ts'
import { membersOf, smallestTeam, splitTeams, TEAM_MAX, TEAM_MIN, teamColor } from './teams.ts'

const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i}`)

describe('teams', () => {
  it('splits into teams of 3 to 5 with near-even sizes', () => {
    for (const n of [6, 11, 12, 30, 47, 150]) {
      const a = splitTeams(ids(n), createRng(n))
      const sizes = new Map<string, number>()
      for (const t of Object.values(a)) sizes.set(t, (sizes.get(t) ?? 0) + 1)
      const values = [...sizes.values()]
      expect(Math.max(...values)).toBeLessThanOrEqual(TEAM_MAX)
      expect(Math.min(...values)).toBeGreaterThanOrEqual(TEAM_MIN)
      expect(Math.max(...values) - Math.min(...values)).toBeLessThanOrEqual(1)
      expect(Object.keys(a)).toHaveLength(n)
    }
  })
  it('puts a tiny group in one team', () => {
    expect(new Set(Object.values(splitTeams(ids(4), createRng(1))))).toEqual(new Set(['t1']))
  })
  it('late joiners go to the smallest team; members and colours', () => {
    const a = { a: 't1', b: 't1', c: 't2' }
    expect(smallestTeam(a)).toBe('t2')
    expect(membersOf('t1', a)).toEqual(['a', 'b'])
    expect(membersOf('a', {})).toEqual(['a'])
    expect(teamColor('t2')).toBe('#56B4E9')
  })
})
