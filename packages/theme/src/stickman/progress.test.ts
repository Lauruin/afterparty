import { describe, expect, it } from 'vitest'
import { ACCESSORIES, AVATAR_COLORS } from './cosmetics.ts'
import {
  ACCESSORY_UNLOCKS,
  COLOR_UNLOCKS,
  clampXp,
  isLookUnlockedAt,
  levelForXp,
  levelProgress,
  MAX_LEVEL,
  MAX_XP,
  newUnlocks,
  nextUnlock,
  sessionResults,
  unlockedAccessories,
  unlockedColors,
  xpForLevel,
  xpForSession,
} from './progress.ts'

describe('xpForSession', () => {
  it('gives nothing when no round was played', () => {
    expect(xpForSession({ rounds: 0, score: 900, rank: 1, players: 5 })).toBe(0)
  })
  it('adds participation, score and placement', () => {
    expect(xpForSession({ rounds: 6, score: 4200, rank: 1, players: 5 })).toBe(50 + 42 + 60)
    expect(xpForSession({ rounds: 6, score: 4200, rank: 3, players: 5 })).toBe(50 + 42 + 25)
    expect(xpForSession({ rounds: 6, score: 100, rank: 4, players: 5 })).toBe(51)
  })
  it('gives no placement bonus when playing alone', () => {
    expect(xpForSession({ rounds: 3, score: 0, rank: 1, players: 1 })).toBe(50)
  })
  it('caps the score part and ignores negative or odd values', () => {
    expect(xpForSession({ rounds: 3, score: 1_000_000, rank: 9, players: 9 })).toBe(200)
    expect(xpForSession({ rounds: 3, score: -500, rank: 0, players: 3 })).toBe(50)
  })
})

describe('levels', () => {
  it('uses growing thresholds', () => {
    expect([1, 2, 3, 4].map(xpForLevel)).toEqual([0, 100, 300, 600])
    expect(levelForXp(0)).toBe(1)
    expect(levelForXp(99)).toBe(1)
    expect(levelForXp(100)).toBe(2)
    expect(levelForXp(599)).toBe(3)
    expect(levelForXp(600)).toBe(4)
  })
  it('stops at the maximum level', () => {
    expect(levelForXp(xpForLevel(MAX_LEVEL))).toBe(MAX_LEVEL)
    expect(levelForXp(10_000_000)).toBe(MAX_LEVEL)
    expect(levelProgress(10_000_000)).toEqual({ level: MAX_LEVEL, into: 0, span: 0, fraction: 1 })
  })
  it('reports progress inside a level', () => {
    expect(levelProgress(150)).toEqual({ level: 2, into: 50, span: 200, fraction: 0.25 })
    expect(levelProgress(0).fraction).toBe(0)
  })
})

describe('unlocks', () => {
  it('covers every known accessory and colour once', () => {
    expect(Object.keys(ACCESSORY_UNLOCKS).sort()).toEqual([...ACCESSORIES].sort())
    expect(Object.keys(COLOR_UNLOCKS).sort()).toEqual([...AVATAR_COLORS].sort())
    expect(Math.max(...Object.values(ACCESSORY_UNLOCKS))).toBeLessThanOrEqual(MAX_LEVEL)
  })
  it('starts with a usable set and unlocks everything at the maximum level', () => {
    expect(unlockedAccessories(1)).toHaveLength(4)
    expect(unlockedColors(1)).toHaveLength(3)
    expect(unlockedAccessories(MAX_LEVEL)).toEqual([...ACCESSORIES])
    expect(unlockedColors(MAX_LEVEL)).toEqual([...AVATAR_COLORS])
  })
  it('lists what a level-up unlocks, including several levels at once', () => {
    expect(newUnlocks(0, 50)).toEqual([])
    expect(newUnlocks(50, 120)).toEqual([{ kind: 'accessory', id: 'beanie' }])
    expect(newUnlocks(0, xpForLevel(3))).toEqual([
      { kind: 'color', id: '#CC79A7' },
      { kind: 'accessory', id: 'beanie' },
      { kind: 'accessory', id: 'headphones' },
    ])
    expect(newUnlocks(500, 100)).toEqual([])
  })
})

describe('nextUnlock', () => {
  it('names the closest locked item', () => {
    expect(nextUnlock(1)).toEqual({ kind: 'accessory', id: 'beanie', level: 2 })
    expect(nextUnlock(2)?.level).toBe(3)
  })
  it('is null at the maximum level', () => {
    expect(nextUnlock(MAX_LEVEL)).toBeNull()
  })
})

describe('clampXp', () => {
  it('keeps whole numbers in range and rejects anything else', () => {
    expect(clampXp(120.7)).toBe(120)
    expect(clampXp(1e300)).toBe(MAX_XP)
    for (const bad of [-1, Number.NaN, Number.POSITIVE_INFINITY, '5', null, undefined])
      expect(clampXp(bad)).toBeNull()
  })
})

describe('isLookUnlockedAt', () => {
  it('needs both the colour and the accessory to be open', () => {
    expect(isLookUnlockedAt(1, { color: '#E69F00', accessory: 'cap' })).toBe(true)
    expect(isLookUnlockedAt(1, { color: '#0072B2', accessory: 'cap' })).toBe(false)
    expect(isLookUnlockedAt(1, { color: '#E69F00', accessory: 'crown' })).toBe(false)
    expect(isLookUnlockedAt(MAX_LEVEL, { color: '#0072B2', accessory: 'crown' })).toBe(true)
    expect(isLookUnlockedAt(MAX_LEVEL, { color: 'red', accessory: 'cap' })).toBe(false)
  })
})

describe('sessionResults', () => {
  it('ranks by score with shared ranks for ties', () => {
    const r = sessionResults(
      [
        { id: 'a', score: 100 },
        { id: 'b', score: 300 },
        { id: 'c', score: 100 },
        { id: 'd', score: 0 },
      ],
      4,
    )
    expect(r.get('b')).toEqual({ rounds: 4, score: 300, rank: 1, players: 4 })
    expect(r.get('a')?.rank).toBe(2)
    expect(r.get('c')?.rank).toBe(2)
    expect(r.get('d')?.rank).toBe(4)
  })
  it('handles an empty room', () => {
    expect(sessionResults([], 3).size).toBe(0)
  })
})
