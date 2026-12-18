import {
  canBuyAny,
  POWER_UP_PRICES,
  type PowerUpId,
  type ShopChoice,
  type ShopPrivate,
  shopOffers,
} from '@afterparty/engine'

/**
 * Power-up shop between rounds (T6.2, D70): pure rules, so the round runner and its tests share
 * them. The shop replaces the map phase when power-ups are on and someone can afford something
 * for the next round; the host keeps showing the session map.
 */

/** Longest shop at timeScale 1; it ends early once every connected player is ready. */
export const SHOP_BASE_MS = 20_000

export function shopDurationMs(timeScale: number, baseMs = SHOP_BASE_MS): number {
  return Math.max(0, Math.round(baseMs * timeScale))
}

export interface Shop {
  /** The round the power-ups are for. */
  roundIndex: number
  /** Power-ups the next round's mode supports with its items. */
  eligible: PowerUpId[]
  choices: Record<string, ShopChoice>
}

export interface ShopPlayer {
  id: string
  connected: boolean
  coins: number
}

export function createShop(roundIndex: number, eligible: readonly PowerUpId[]): Shop {
  return { roundIndex, eligible: [...eligible], choices: {} }
}

/** Open the shop only if it is on and at least one connected player can buy something. */
export function shouldOpenShop(
  enabled: boolean,
  eligible: readonly PowerUpId[],
  players: readonly ShopPlayer[],
): boolean {
  return enabled && players.some((p) => p.connected && canBuyAny(p.coins, eligible))
}

/**
 * Buy (`powerUp`) or skip (null). One choice per player and shop; returns the price to deduct,
 * or null when refused (already chose, not eligible, too expensive).
 */
export function choose(
  shop: Shop,
  playerId: string,
  coins: number,
  powerUp: PowerUpId | null,
): number | null {
  if (shop.choices[playerId] !== undefined) return null
  if (powerUp === null) {
    shop.choices[playerId] = 'skip'
    return 0
  }
  const offer = shopOffers(coins, shop.eligible).find((o) => o.id === powerUp)
  if (!offer || offer.blocked) return null
  shop.choices[playerId] = powerUp
  return offer.price
}

/** Ready = chose something, or cannot afford anything (nothing to decide). */
export function isReady(shop: Shop, p: ShopPlayer): boolean {
  return shop.choices[p.id] !== undefined || !canBuyAny(p.coins, shop.eligible)
}

/** "N of M ready" over connected players. */
export function readiness(
  shop: Shop,
  players: readonly ShopPlayer[],
): { ready: number; total: number } {
  const connected = players.filter((p) => p.connected)
  return { ready: connected.filter((p) => isReady(shop, p)).length, total: connected.length }
}

export function allReady(shop: Shop, players: readonly ShopPlayer[]): boolean {
  const r = readiness(shop, players)
  return r.total > 0 && r.ready === r.total
}

/** Power-ups bought in this shop, by player id (the next round's `ctx.powerUps`). */
export function purchases(shop: Shop): Record<string, PowerUpId> {
  const out: Record<string, PowerUpId> = {}
  for (const [id, c] of Object.entries(shop.choices)) if (c !== 'skip') out[id] = c
  return out
}

export function shopPrivate(shop: Shop, modeId: string, p: ShopPlayer): ShopPrivate {
  return {
    kind: 'shop',
    roundIndex: shop.roundIndex,
    modeId,
    coins: p.coins,
    offers: shopOffers(p.coins, shop.eligible),
    choice: shop.choices[p.id] ?? null,
  }
}

/** Coins to give back when a round with purchases is skipped before it starts. */
export function refunds(bought: Readonly<Record<string, PowerUpId>>): Record<string, number> {
  const out: Record<string, number> = {}
  for (const [id, p] of Object.entries(bought)) out[id] = POWER_UP_PRICES[p]
  return out
}
