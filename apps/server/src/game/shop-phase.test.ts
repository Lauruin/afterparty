import { POWER_UP_PRICES } from '@afterparty/engine'
import { describe, expect, it } from 'vitest'
import {
  allReady,
  choose,
  createShop,
  isReady,
  purchases,
  readiness,
  refunds,
  SHOP_BASE_MS,
  type ShopPlayer,
  shopDurationMs,
  shopPrivate,
  shouldOpenShop,
} from './shop-phase.ts'

const ALL = ['fifty-fifty', 'shield', 'double'] as const
const p = (id: string, coins: number, connected = true): ShopPlayer => ({ id, coins, connected })

describe('shop phase', () => {
  it('lasts 20 s scaled by the time scale', () => {
    expect(shopDurationMs(1)).toBe(SHOP_BASE_MS)
    expect(shopDurationMs(0.75)).toBe(15_000)
    expect(shopDurationMs(2)).toBe(40_000)
    expect(shopDurationMs(-1)).toBe(0)
  })

  it('opens only when on and a connected player can afford an eligible power-up', () => {
    expect(shouldOpenShop(true, ALL, [p('a', 10)])).toBe(true)
    expect(shouldOpenShop(false, ALL, [p('a', 100)])).toBe(false)
    expect(shouldOpenShop(true, [], [p('a', 100)])).toBe(false)
    expect(shouldOpenShop(true, ALL, [p('a', 9), p('b', 100, false)])).toBe(false)
    expect(shouldOpenShop(true, ['double'], [p('a', 19)])).toBe(false)
    expect(shouldOpenShop(true, ALL, [])).toBe(false)
  })

  it('one choice per player: buy within budget and eligibility, or skip', () => {
    const shop = createShop(2, ['shield', 'double'])
    expect(choose(shop, 'a', 5, 'shield')).toBeNull() // too expensive
    expect(choose(shop, 'a', 50, 'fifty-fifty')).toBeNull() // not in this mode
    expect(choose(shop, 'a', 50, 'double')).toBe(POWER_UP_PRICES.double)
    expect(choose(shop, 'a', 50, 'shield')).toBeNull() // at most one
    expect(choose(shop, 'a', 50, null)).toBeNull()
    expect(choose(shop, 'b', 50, null)).toBe(0)
    expect(choose(shop, 'b', 50, 'shield')).toBeNull()
    expect(purchases(shop)).toEqual({ a: 'double' })
  })

  it('counts connected players who chose or cannot afford anything as ready', () => {
    const shop = createShop(1, ALL)
    const players = [p('a', 30), p('b', 3), p('c', 30), p('d', 30, false)]
    expect(isReady(shop, p('b', 3))).toBe(true)
    expect(readiness(shop, players)).toEqual({ ready: 1, total: 3 })
    expect(allReady(shop, players)).toBe(false)
    choose(shop, 'a', 30, 'shield')
    choose(shop, 'c', 30, null)
    expect(readiness(shop, players)).toEqual({ ready: 3, total: 3 })
    expect(allReady(shop, players)).toBe(true)
    expect(allReady(shop, [p('x', 50, false)])).toBe(false)
  })

  it('private view lists every offer with the reason it is blocked', () => {
    const shop = createShop(3, ['shield', 'double'])
    const v = shopPrivate(shop, 'pop-quiz', p('a', 15))
    expect(v.kind).toBe('shop')
    expect(v.roundIndex).toBe(3)
    expect(v.coins).toBe(15)
    expect(v.choice).toBeNull()
    expect(v.offers.map((o) => [o.id, o.blocked])).toEqual([
      ['fifty-fifty', 'notInMode'],
      ['shield', null],
      ['double', 'tooExpensive'],
    ])
    choose(shop, 'a', 15, 'shield')
    expect(shopPrivate(shop, 'pop-quiz', p('a', 5)).choice).toBe('shield')
  })

  it('refunds the price of every bought power-up', () => {
    expect(refunds({ a: 'shield', b: 'fifty-fifty' })).toEqual({
      a: POWER_UP_PRICES.shield,
      b: POWER_UP_PRICES['fifty-fifty'],
    })
    expect(refunds({})).toEqual({})
  })
})
