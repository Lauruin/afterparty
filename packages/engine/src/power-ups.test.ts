import { describe, expect, it } from 'vitest'
import {
  activePowerUp,
  boostCorrect,
  botShopChoice,
  canBuyAny,
  coinsForPoints,
  createPowerUpUse,
  fiftyFiftyApplies,
  fiftyFiftyRemove,
  isPowerUpId,
  POWER_UP_PRICES,
  parseShopPrivate,
  powerUpStatus,
  shopOffers,
  streakAfterMiss,
} from './power-ups.ts'
import { createRng } from './rng.ts'

describe('coinsForPoints', () => {
  it('floors round points / 100', () => {
    expect(coinsForPoints(0)).toBe(0)
    expect(coinsForPoints(99)).toBe(0)
    expect(coinsForPoints(100)).toBe(1)
    expect(coinsForPoints(1999)).toBe(19)
  })
  it('gives nothing for losses or bad input', () => {
    expect(coinsForPoints(-500)).toBe(0)
    expect(coinsForPoints(Number.NaN)).toBe(0)
    expect(coinsForPoints(Number.POSITIVE_INFINITY)).toBe(0)
  })
})

describe('shop offers', () => {
  it('blocks power-ups the mode does not support, then the ones too expensive', () => {
    const offers = shopOffers(15, ['shield', 'double'])
    expect(offers).toEqual([
      { id: 'fifty-fifty', price: POWER_UP_PRICES['fifty-fifty'], blocked: 'notInMode' },
      { id: 'shield', price: POWER_UP_PRICES.shield, blocked: null },
      { id: 'double', price: POWER_UP_PRICES.double, blocked: 'tooExpensive' },
    ])
  })
  it('canBuyAny needs one eligible, affordable offer', () => {
    expect(canBuyAny(100, [])).toBe(false)
    expect(canBuyAny(9, ['shield', 'double', 'fifty-fifty'])).toBe(false)
    expect(canBuyAny(10, ['shield'])).toBe(true)
    expect(canBuyAny(10, ['double'])).toBe(false)
  })
  it('fifty-fifty and double cost the same (a balance drop must not reveal a fifty-fifty)', () => {
    expect(POWER_UP_PRICES['fifty-fifty']).toBe(POWER_UP_PRICES.double)
  })
  it('isPowerUpId', () => {
    expect(isPowerUpId('shield')).toBe(true)
    expect(isPowerUpId('nope')).toBe(false)
    expect(isPowerUpId(3)).toBe(false)
  })
})

describe('fifty-fifty', () => {
  it('applies only from 4 options', () => {
    expect(fiftyFiftyApplies(2)).toBe(false)
    expect(fiftyFiftyApplies(3)).toBe(false)
    expect(fiftyFiftyApplies(4)).toBe(true)
  })
  it('removes two distinct wrong options, never the correct one, deterministically', () => {
    for (let seed = 0; seed < 50; seed++) {
      for (let correct = 0; correct < 4; correct++) {
        const removed = fiftyFiftyRemove(4, correct, createRng(seed))
        expect(removed).toHaveLength(2)
        expect(new Set(removed).size).toBe(2)
        expect(removed).not.toContain(correct)
        expect(removed.every((i) => i >= 0 && i < 4)).toBe(true)
        expect(removed).toEqual([...removed].sort((a, b) => a - b))
        expect(fiftyFiftyRemove(4, correct, createRng(seed))).toEqual(removed)
      }
    }
  })
  it('removes nothing on true/false or 3 options', () => {
    expect(fiftyFiftyRemove(2, 0, createRng(1))).toEqual([])
    expect(fiftyFiftyRemove(3, 1, createRng(1))).toEqual([])
  })
  it('works with more than 4 options', () => {
    const removed = fiftyFiftyRemove(6, 5, createRng(3))
    expect(removed).toHaveLength(2)
    expect(removed).not.toContain(5)
  })
})

describe('shield and double', () => {
  it('double doubles the first positive score only', () => {
    const u = createPowerUpUse({ a: 'double' })
    expect(boostCorrect(u, 'a', 0)).toEqual({ points: 0, used: null })
    expect(activePowerUp(u, 'a')).toBe('double')
    expect(boostCorrect(u, 'a', 870)).toEqual({ points: 1740, used: 'double' })
    expect(boostCorrect(u, 'a', 900)).toEqual({ points: 900, used: null })
    expect(activePowerUp(u, 'a')).toBeNull()
  })
  it('shield keeps a running streak once', () => {
    const u = createPowerUpUse({ a: 'shield' })
    expect(streakAfterMiss(u, 'a', 0)).toEqual({ streak: 0, used: null })
    expect(streakAfterMiss(u, 'a', 3)).toEqual({ streak: 3, used: 'shield' })
    expect(streakAfterMiss(u, 'a', 3)).toEqual({ streak: 0, used: null })
  })
  it('a power-up only does its own job; no power-up does nothing', () => {
    const u = createPowerUpUse({ a: 'shield', b: 'double', c: 'fifty-fifty' })
    expect(boostCorrect(u, 'a', 500).points).toBe(500)
    expect(streakAfterMiss(u, 'b', 2).streak).toBe(0)
    expect(boostCorrect(u, 'c', 500).points).toBe(500)
    expect(streakAfterMiss(u, 'z', 2)).toEqual({ streak: 0, used: null })
    expect(powerUpStatus(u, 'z')).toBeNull()
    expect(powerUpStatus(u, 'b')).toEqual({ id: 'double', used: false })
  })
  it('copies the held map', () => {
    const held = { a: 'double' as const }
    const u = createPowerUpUse(held)
    boostCorrect(u, 'a', 100)
    expect(held).toEqual({ a: 'double' })
    expect(powerUpStatus(u, 'a')).toEqual({ id: 'double', used: true })
  })
})

describe('shop private parsing and bots', () => {
  const valid = {
    kind: 'shop',
    roundIndex: 2,
    modeId: 'pop-quiz',
    coins: 12,
    offers: [
      { id: 'shield', price: 10, blocked: null },
      { id: 'double', price: 20, blocked: 'tooExpensive' },
      { id: 'bogus', price: 1, blocked: null },
    ],
    choice: null,
  }
  it('keeps valid offers and drops unknown ones', () => {
    const v = parseShopPrivate(valid)
    expect(v?.offers.map((o) => o.id)).toEqual(['shield', 'double'])
    expect(v?.choice).toBeNull()
    expect(parseShopPrivate({ ...valid, choice: 'skip' })?.choice).toBe('skip')
    expect(parseShopPrivate({ ...valid, choice: 'bogus' })?.choice).toBeNull()
  })
  it('rejects other payloads', () => {
    expect(parseShopPrivate(null)).toBeNull()
    expect(parseShopPrivate({ index: 0, choice: 1 })).toBeNull()
    expect(parseShopPrivate({ ...valid, coins: '12' })).toBeNull()
    expect(parseShopPrivate({ ...valid, offers: 'x' })).toBeNull()
  })
  it('bots pick a buyable offer or skip', () => {
    const rng = createRng(9)
    const seen = new Set<string | null>()
    for (let i = 0; i < 100; i++) seen.add(botShopChoice(rng, shopOffers(12, ['shield', 'double'])))
    expect(seen).toEqual(new Set(['shield', null]))
    expect(botShopChoice(rng, [])).toBeNull()
  })
})
