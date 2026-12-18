import { ACCESSORIES, AVATAR_COLORS } from '@afterparty/theme'
import { clampXp, levelForXp } from '@afterparty/theme/progress'
import type { Look } from '../profile/profile.ts'

/** The phone's copy of its account (server `accountView`, T7.15). Never holds the password. */
export interface AccountView {
  username: string
  xp: number
  level: number
  look: Look | null
  /** XP of the last finished session; `room` is `<room code>:<n>`. */
  last: { room: string; xpBefore: number; gained: number } | null
  createdAt: string
}

function obj(v: unknown): Record<string, unknown> | null {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : null
}

function parseLook(v: unknown): Look | null {
  const o = obj(v)
  return o &&
    (AVATAR_COLORS as readonly unknown[]).includes(o.color) &&
    (ACCESSORIES as readonly unknown[]).includes(o.accessory)
    ? { color: o.color as string, accessory: o.accessory as string }
    : null
}

/** Defensive parse of a server answer or the cached copy; null when it is not an account. */
export function parseAccountView(v: unknown): AccountView | null {
  const o = obj(v)
  if (!o || typeof o.username !== 'string' || !o.username) return null
  const xp = clampXp(o.xp) ?? 0
  const l = obj(o.last)
  const xpBefore = clampXp(l?.xpBefore)
  const gained = clampXp(l?.gained)
  const last =
    l && typeof l.room === 'string' && xpBefore !== null && gained !== null
      ? { room: l.room, xpBefore, gained }
      : null
  return {
    username: o.username,
    xp,
    level: levelForXp(xp),
    look: parseLook(o.look),
    last,
    createdAt: typeof o.createdAt === 'string' ? o.createdAt : '',
  }
}

/** The account's award for the session that just ended in room `code`, if there is one. */
export function lastAwardIn(
  account: AccountView | null,
  code: string,
): { key: string; xpBefore: number; gained: number } | null {
  const last = account?.last
  if (!last?.room.startsWith(`${code}:`)) return null
  return { key: last.room, xpBefore: last.xpBefore, gained: last.gained }
}
