import type { ShopPrivate } from '@afterparty/engine'
import { describe, expect, it } from 'vitest'
import { shopStage } from './PhoneShop.tsx'

const shop = (p: Partial<ShopPrivate> = {}): ShopPrivate => ({
  kind: 'shop',
  roundIndex: 1,
  modeId: 'pop-quiz',
  coins: 15,
  offers: [
    { id: 'fifty-fifty', price: 20, blocked: 'tooExpensive' },
    { id: 'shield', price: 10, blocked: null },
    { id: 'double', price: 20, blocked: 'tooExpensive' },
  ],
  choice: null,
  ...p,
})

describe('shopStage', () => {
  it('shows the shelf while something is buyable', () => {
    expect(shopStage(shop())).toBe('choose')
  })
  it('shows the server choice, or the pending tap before the server answers', () => {
    expect(shopStage(shop({ choice: 'shield' }))).toBe('bought')
    expect(shopStage(shop({ choice: 'skip' }))).toBe('skipped')
    expect(shopStage(shop(), 'shield')).toBe('bought')
    expect(shopStage(shop(), 'skip')).toBe('skipped')
    expect(shopStage(shop({ choice: 'skip' }), 'shield')).toBe('skipped')
  })
  it('says "not enough coins" when nothing is buyable', () => {
    const broke = shop({
      coins: 3,
      offers: shop().offers.map((o) => ({ ...o, blocked: 'tooExpensive' as const })),
    })
    expect(shopStage(broke)).toBe('broke')
  })
})
