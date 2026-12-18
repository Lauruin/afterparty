import { describe, expect, it } from 'vitest'
import {
  awardSession,
  EMPTY_PROFILE,
  isLookUnlocked,
  parseProfile,
  randomUnlockedLook,
  releaseSession,
  withLook,
} from './profile.ts'

const result = { rounds: 5, score: 2000, rank: 2, players: 4 }

describe('parseProfile', () => {
  it('falls back to empty for missing, broken or foreign data', () => {
    for (const bad of [null, '', 'nope', '42', 'null', '[]', '{"xp":"x"}'])
      expect(parseProfile(bad)).toEqual(EMPTY_PROFILE)
  })
  it('reads a stored profile', () => {
    const json = JSON.stringify({
      xp: 120.7,
      look: { color: '#009E73', accessory: 'halo' },
      last: { key: 'ABCD', xpBefore: 20, gained: 100 },
    })
    expect(parseProfile(json)).toEqual({
      xp: 120,
      look: { color: '#009E73', accessory: 'halo' },
      last: { key: 'ABCD', xpBefore: 20, gained: 100 },
      attached: false,
    })
    expect(parseProfile('{"xp":5,"attached":true}').attached).toBe(true)
  })
  it('drops unknown looks, negative and absurd numbers', () => {
    const p = parseProfile(
      JSON.stringify({ xp: -5, look: { color: 'red', accessory: 'cap' }, last: { key: '' } }),
    )
    expect(p).toEqual(EMPTY_PROFILE)
    expect(parseProfile('{"xp":1e300}').xp).toBe(1_000_000)
  })
})

describe('awardSession', () => {
  it('adds XP and remembers the award', () => {
    const p = awardSession(EMPTY_PROFILE, 'ABCD', result)
    expect(p.xp).toBe(50 + 20 + 40)
    expect(p.last).toEqual({ key: 'ABCD', xpBefore: 0, gained: 110 })
  })
  it('is idempotent per room until released', () => {
    const once = awardSession(EMPTY_PROFILE, 'ABCD', result)
    expect(awardSession(once, 'ABCD', result)).toBe(once)
    const again = awardSession(releaseSession(once, 'ABCD'), 'ABCD', result)
    expect(again.xp).toBe(220)
  })
  it('a different room awards separately; releasing another room changes nothing', () => {
    const once = awardSession(EMPTY_PROFILE, 'ABCD', result)
    expect(awardSession(once, 'WXYZ', result).xp).toBe(220)
    expect(releaseSession(once, 'WXYZ')).toBe(once)
  })
  it('awards nothing for a session without rounds but still records it', () => {
    const p = awardSession(EMPTY_PROFILE, 'ABCD', { ...result, rounds: 0 })
    expect(p.xp).toBe(0)
    expect(p.last?.gained).toBe(0)
  })
})

describe('looks', () => {
  it('checks a look against the level', () => {
    const look = { color: '#0072B2', accessory: 'crown' }
    expect(isLookUnlocked(0, look)).toBe(false)
    expect(isLookUnlocked(0, { color: '#E69F00', accessory: 'cap' })).toBe(true)
    expect(isLookUnlocked(100_000, look)).toBe(true)
  })
  it('stores the chosen look', () => {
    expect(withLook(EMPTY_PROFILE, { color: '#E69F00', accessory: 'cap' }).look?.accessory).toBe(
      'cap',
    )
  })
})

describe('randomUnlockedLook (the dice)', () => {
  const COLORS_L1 = ['#E69F00', '#56B4E9', '#009E73']
  const ACC_L1 = ['cap', 'glasses', 'party-hat', 'bow']

  it('only rolls unlocked items, whatever the random number', () => {
    for (let i = 0; i < 50; i++) {
      const look = randomUnlockedLook(0, () => i / 50, [], null)
      expect(COLORS_L1).toContain(look.color)
      expect(ACC_L1).toContain(look.accessory)
    }
    expect(randomUnlockedLook(0, () => 0.999999, [], null)).toBeDefined()
  })

  it('never repeats the current look and avoids looks others wear', () => {
    const current = { color: '#E69F00', accessory: 'cap' }
    const taken = COLORS_L1.flatMap((color) =>
      ACC_L1.map((accessory) => ({ color, accessory })),
    ).filter((l) => !(l.color === '#009E73' && l.accessory === 'bow'))
    expect(randomUnlockedLook(0, () => 0, taken, current)).toEqual({
      color: '#009E73',
      accessory: 'bow',
    })
    // everything taken: any unlocked look but the current one
    const all = [...taken, { color: '#009E73', accessory: 'bow' }]
    expect(randomUnlockedLook(0, () => 0, all, current)).not.toEqual(current)
  })
})
