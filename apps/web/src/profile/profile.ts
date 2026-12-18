import { ACCESSORIES, AVATAR_COLORS } from '@afterparty/theme'
import {
  clampXp,
  isLookUnlockedAt,
  levelForXp,
  MAX_XP,
  type SessionResult,
  unlockedAccessories,
  unlockedColors,
  xpForSession,
} from '@afterparty/theme/progress'

/**
 * Device profile (T7.8, D82): the guest's progress in localStorage. Pure parse/update functions
 * here; `profile-store.ts` does the storage. Unlocks are derived from `xp`. A logged-in player's
 * progress lives on the server account instead (T7.15, D91); this profile can be attached to
 * one account once (`attached`).
 */

export interface Look {
  color: string
  accessory: string
}

export interface LastSession {
  /** Room code: one award per session (cleared when that room is back in the lobby). */
  key: string
  xpBefore: number
  gained: number
}

export interface Profile {
  xp: number
  /** The look the player picked last; applied again when joining the next lobby. */
  look: Look | null
  last: LastSession | null
  /** Already attached to an account (T7.15): its XP is not offered to a second account. */
  attached: boolean
}

export const EMPTY_PROFILE: Profile = { xp: 0, look: null, last: null, attached: false }

const count = clampXp

/** Defensive parse of the stored JSON: anything unexpected falls back to the empty profile. */
export function parseProfile(json: string | null): Profile {
  if (!json) return EMPTY_PROFILE
  let raw: unknown
  try {
    raw = JSON.parse(json)
  } catch {
    return EMPTY_PROFILE
  }
  if (typeof raw !== 'object' || raw === null) return EMPTY_PROFILE
  const o = raw as Record<string, unknown>
  const xp = count(o.xp) ?? 0
  const lk = o.look as Partial<Look> | null | undefined
  const look =
    lk &&
    typeof lk.color === 'string' &&
    typeof lk.accessory === 'string' &&
    (AVATAR_COLORS as readonly string[]).includes(lk.color) &&
    (ACCESSORIES as readonly string[]).includes(lk.accessory)
      ? { color: lk.color, accessory: lk.accessory }
      : null
  const ls = o.last as Partial<LastSession> | null | undefined
  const xpBefore = count(ls?.xpBefore)
  const gained = count(ls?.gained)
  const last =
    ls && typeof ls.key === 'string' && ls.key && xpBefore !== null && gained !== null
      ? { key: ls.key, xpBefore, gained }
      : null
  return { xp, look, last, attached: o.attached === true }
}

/** Awards a finished session once per `key`; a second call with the same key changes nothing. */
export function awardSession(profile: Profile, key: string, result: SessionResult): Profile {
  if (profile.last?.key === key) return profile
  const gained = xpForSession(result)
  return {
    ...profile,
    xp: Math.min(MAX_XP, profile.xp + gained),
    last: { key, xpBefore: profile.xp, gained },
  }
}

/** The room is in the lobby again (play again): its next final screen earns a new award. */
export function releaseSession(profile: Profile, key: string): Profile {
  return profile.last?.key === key ? { ...profile, last: null } : profile
}

export function withLook(profile: Profile, look: Look | null): Profile {
  return { ...profile, look }
}

/** Is this look allowed at this XP? For guests only a local courtesy: the server cannot tell. */
export function isLookUnlocked(xp: number, look: Look): boolean {
  return isLookUnlockedAt(levelForXp(xp), look)
}

/**
 * The dice ("New look"): a random look from the player's unlocked colours and accessories, not
 * the current one, preferring looks nobody in the room wears. Locked items never come up.
 */
export function randomUnlockedLook(
  xp: number,
  random: () => number,
  taken: readonly Look[],
  current: Look | null,
): Look {
  const level = levelForXp(xp)
  const same = (a: Look) => (b: Look | null) =>
    b !== null && a.color === b.color && a.accessory === b.accessory
  const all = unlockedColors(level).flatMap((color) =>
    unlockedAccessories(level).map((accessory): Look => ({ color, accessory })),
  )
  const notCurrent = all.filter((l) => !same(l)(current))
  const free = notCurrent.filter((l) => !taken.some(same(l)))
  const pool = free.length > 0 ? free : notCurrent.length > 0 ? notCurrent : all
  return pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))] as Look
}
