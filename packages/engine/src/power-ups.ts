import type { Rng } from './rng.ts'

/**
 * Coins and power-ups (T6.2, D70). All pure. Coins are earned per round and spent in the shop
 * phase between rounds; a power-up bought there works in the NEXT round only.
 */

export const POWER_UP_IDS = ['fifty-fifty', 'shield', 'double'] as const
export type PowerUpId = (typeof POWER_UP_IDS)[number]

/**
 * Prices in coins. fifty-fifty and double cost the same on purpose: coin balances are synced,
 * so a balance drop must not tell the room who holds a fifty-fifty.
 */
export const POWER_UP_PRICES: Readonly<Record<PowerUpId, number>> = {
  shield: 10,
  double: 20,
  'fifty-fifty': 20,
}

/** Round points per coin. */
export const POINTS_PER_COIN = 100

/** Coins earned for a round: floor(round points / 100); a round with a net loss earns 0. */
export function coinsForPoints(points: number): number {
  if (!Number.isFinite(points) || points <= 0) return 0
  return Math.floor(points / POINTS_PER_COIN)
}

export function isPowerUpId(v: unknown): v is PowerUpId {
  return typeof v === 'string' && (POWER_UP_IDS as readonly string[]).includes(v)
}

/** Why a power-up cannot be bought right now (for the phone), or null when it can. */
export type OfferBlock = 'notInMode' | 'tooExpensive'

export interface ShopOffer {
  id: PowerUpId
  price: number
  blocked: OfferBlock | null
}

/** The shop shelf for one player: every power-up, with the reason it is disabled. */
export function shopOffers(coins: number, eligible: readonly PowerUpId[]): ShopOffer[] {
  return POWER_UP_IDS.map((id) => {
    const price = POWER_UP_PRICES[id]
    const blocked: OfferBlock | null = !eligible.includes(id)
      ? 'notInMode'
      : coins < price
        ? 'tooExpensive'
        : null
    return { id, price, blocked }
  })
}

/** Can this player buy anything for the next round? */
export function canBuyAny(coins: number, eligible: readonly PowerUpId[]): boolean {
  return shopOffers(coins, eligible).some((o) => o.blocked === null)
}

/** A bought power-up, or 'skip'. */
export type ShopChoice = PowerUpId | 'skip'

/** The shop as one phone sees it (server → `private` message; `kind` tells it from mode data). */
export interface ShopPrivate {
  kind: 'shop'
  /** The round the power-ups are for. */
  roundIndex: number
  modeId: string
  coins: number
  offers: ShopOffer[]
  choice: ShopChoice | null
}

const OFFER_BLOCKS: readonly (OfferBlock | null)[] = ['notInMode', 'tooExpensive', null]

/** Validates a `private` payload as a shop view (phones and bots); null for anything else. */
export function parseShopPrivate(data: unknown): ShopPrivate | null {
  if (!data || typeof data !== 'object') return null
  const d = data as Record<string, unknown>
  if (d.kind !== 'shop' || typeof d.roundIndex !== 'number' || typeof d.modeId !== 'string')
    return null
  if (typeof d.coins !== 'number' || !Array.isArray(d.offers)) return null
  const offers = d.offers.flatMap((o: unknown): ShopOffer[] => {
    const x = (o ?? {}) as Record<string, unknown>
    return isPowerUpId(x.id) &&
      typeof x.price === 'number' &&
      OFFER_BLOCKS.includes(x.blocked as OfferBlock | null)
      ? [{ id: x.id, price: x.price, blocked: x.blocked as OfferBlock | null }]
      : []
  })
  const choice = d.choice === 'skip' || isPowerUpId(d.choice) ? d.choice : null
  return {
    kind: 'shop',
    roundIndex: d.roundIndex,
    modeId: d.modeId,
    coins: d.coins,
    offers,
    choice,
  }
}

/** Bots buy randomly: one of the buyable offers or skip, with equal chance. */
export function botShopChoice(rng: Rng, offers: readonly ShopOffer[]): PowerUpId | null {
  const options: (PowerUpId | null)[] = [
    ...offers.filter((o) => o.blocked === null).map((o) => o.id),
    null,
  ]
  return rng.pick(options)
}

// --- fifty-fifty --------------------------------------------------------------------------------

/** fifty-fifty only works on choice questions with at least this many options. */
export const FIFTY_FIFTY_MIN_OPTIONS = 4

export function fiftyFiftyApplies(optionCount: number): boolean {
  return optionCount >= FIFTY_FIFTY_MIN_OPTIONS
}

/**
 * Two wrong option indexes to hide for one player, ascending; [] when the question has fewer
 * than 4 options. `rng` should be forked per player and item so the result is stable.
 */
export function fiftyFiftyRemove(optionCount: number, correctIndex: number, rng: Rng): number[] {
  if (!fiftyFiftyApplies(optionCount)) return []
  const wrong = Array.from({ length: optionCount }, (_, i) => i).filter((i) => i !== correctIndex)
  return rng
    .shuffle(wrong)
    .slice(0, 2)
    .sort((a, b) => a - b)
}

// --- shield and double inside a round -----------------------------------------------------------

/** Power-ups held in one round and which of them fired (lives in a mode's state; private). */
export interface PowerUpUse {
  held: Record<string, PowerUpId>
  used: Record<string, true>
}

export function createPowerUpUse(held: Readonly<Record<string, PowerUpId>> = {}): PowerUpUse {
  return { held: { ...held }, used: {} }
}

/** The player's power-up if it is still waiting to fire (fifty-fifty never "fires"). */
export function activePowerUp(u: PowerUpUse, playerId: string): PowerUpId | null {
  const id = u.held[playerId]
  return id && !u.used[playerId] ? id : null
}

/** A correct answer: `double` doubles the first positive score of the round. */
export function boostCorrect(
  u: PowerUpUse,
  playerId: string,
  points: number,
): { points: number; used: PowerUpId | null } {
  if (activePowerUp(u, playerId) !== 'double' || !(points > 0)) return { points, used: null }
  u.used[playerId] = true
  return { points: points * 2, used: 'double' }
}

/** A miss: `shield` keeps a running streak once; with no streak to save it stays unused. */
export function streakAfterMiss(
  u: PowerUpUse,
  playerId: string,
  streak: number,
): { streak: number; used: PowerUpId | null } {
  if (activePowerUp(u, playerId) !== 'shield' || streak <= 0) return { streak: 0, used: null }
  u.used[playerId] = true
  return { streak, used: 'shield' }
}

/** What a phone shows about its power-up during a round. */
export interface PowerUpStatus {
  id: PowerUpId
  used: boolean
}

export function powerUpStatus(u: PowerUpUse, playerId: string): PowerUpStatus | null {
  const id = u.held[playerId]
  return id ? { id, used: u.used[playerId] === true } : null
}
