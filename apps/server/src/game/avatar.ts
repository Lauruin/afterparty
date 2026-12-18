/**
 * Player avatars: a colour plus one accessory (docs/art-direction.md §2 and §3).
 * Stored in `PlayerState.avatar` as JSON `{color, accessory}`; the web app draws it.
 */

import {
  ACCESSORIES as AVATAR_ACCESSORIES,
  AVATAR_COLORS,
  type Accessory as AvatarAccessory,
  type AvatarColor,
} from '@afterparty/theme/cosmetics'

export type { AvatarAccessory, AvatarColor }
export { AVATAR_ACCESSORIES, AVATAR_COLORS }

export interface Avatar {
  color: AvatarColor
  accessory: AvatarAccessory
}

const COMBINATIONS = AVATAR_COLORS.length * AVATAR_ACCESSORIES.length

function fromIndex(i: number): Avatar {
  const color = AVATAR_COLORS[i % AVATAR_COLORS.length] as AvatarColor
  const accessory = AVATAR_ACCESSORIES[
    Math.floor(i / AVATAR_COLORS.length) % AVATAR_ACCESSORIES.length
  ] as AvatarAccessory
  return { color, accessory }
}

/**
 * A random avatar as JSON. Prefers combinations not in `taken` (JSON strings of other players)
 * and never returns `current` when another combination exists. `random` returns [0, 1).
 * `allowed` limits the pool (an account's unlocked looks, T7.15); it must allow at least one.
 */
export function randomAvatar(
  random: () => number,
  taken: ReadonlySet<string> = new Set(),
  current?: string,
  allowed: (a: Avatar) => boolean = () => true,
): string {
  const all = Array.from({ length: COMBINATIONS }, (_, i) => fromIndex(i))
    .filter(allowed)
    .map((a) => JSON.stringify(a))
  const notCurrent = all.filter((a) => a !== current)
  const free = notCurrent.filter((a) => !taken.has(a))
  const pool = free.length > 0 ? free : notCurrent
  return pool[Math.floor(random() * pool.length)] as string
}
