import { ACCESSORIES, AVATAR_COLORS } from './cosmetics.ts'

/**
 * Cross-session progress (T7.8, D82; shared with the server since T7.15, D91): pure functions
 * from XP to levels and unlocked cosmetics. The phone uses them for the device profile, the
 * server for accounts (awards at session end, unlock checks). Nothing here touches storage.
 */

export interface SessionResult {
  /** Rounds that were played in the session (0 = it never really started). */
  rounds: number
  score: number
  /** 1-based rank (ties share a rank). */
  rank: number
  players: number
}

/** XP cap: far above the maximum level, keeps a tampered value from becoming Infinity. */
export const MAX_XP = 1_000_000

/** A stored or received XP value as a whole number in 0..MAX_XP; null when it is not a number. */
export function clampXp(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0
    ? Math.min(Math.floor(v), MAX_XP)
    : null
}

export const XP_PARTICIPATION = 50
/** One XP per 100 points (the same unit as shop coins), capped so one huge score cannot skip levels. */
export const XP_SCORE_CAP = 150
export const XP_PLACES = [60, 40, 25] as const

/** XP for one finished session: participation + score + placement (placement needs company). */
export function xpForSession(r: SessionResult): number {
  if (r.rounds < 1) return 0
  const fromScore = Math.min(XP_SCORE_CAP, Math.max(0, Math.floor(r.score / 100)))
  const place = r.players >= 2 ? (XP_PLACES[r.rank - 1] ?? 0) : 0
  return XP_PARTICIPATION + fromScore + place
}

export const MAX_LEVEL = 20

/** Total XP at which `level` starts: 0, 100, 300, 600, … (50·L·(L−1)). */
export function xpForLevel(level: number): number {
  return 50 * level * (level - 1)
}

export function levelForXp(xp: number): number {
  let level = 1
  while (level < MAX_LEVEL && xp >= xpForLevel(level + 1)) level++
  return level
}

export interface LevelProgress {
  level: number
  /** XP earned inside the current level. */
  into: number
  /** XP the current level spans (0 at the max level). */
  span: number
  /** 0..1 (1 at the max level). */
  fraction: number
}

export function levelProgress(xp: number): LevelProgress {
  const level = levelForXp(xp)
  if (level >= MAX_LEVEL) return { level, into: 0, span: 0, fraction: 1 }
  const start = xpForLevel(level)
  const span = xpForLevel(level + 1) - start
  const into = Math.max(0, xp) - start
  return { level, into, span, fraction: into / span }
}

type Accessory = (typeof ACCESSORIES)[number]
type Color = (typeof AVATAR_COLORS)[number]

/** Level that unlocks each item; level 1 items are free. Every known id appears exactly once. */
export const ACCESSORY_UNLOCKS: Record<Accessory, number> = {
  cap: 1,
  glasses: 1,
  'party-hat': 1,
  bow: 1,
  beanie: 2,
  headphones: 3,
  scarf: 4,
  mustache: 5,
  flower: 6,
  antenna: 7,
  bandana: 8,
  'cat-ears': 9,
  eyepatch: 10,
  monocle: 12,
  'top-hat': 14,
  halo: 16,
  star: 18,
  crown: 20,
}

export const COLOR_UNLOCKS: Record<Color, number> = {
  '#E69F00': 1,
  '#56B4E9': 1,
  '#009E73': 1,
  '#CC79A7': 3,
  '#D55E00': 5,
  '#0072B2': 7,
}

export interface Unlockable {
  kind: 'accessory' | 'color'
  id: string
}

export function unlockedAccessories(level: number): Accessory[] {
  return ACCESSORIES.filter((a) => ACCESSORY_UNLOCKS[a] <= level)
}

export function unlockedColors(level: number): Color[] {
  return AVATAR_COLORS.filter((c) => COLOR_UNLOCKS[c] <= level)
}

/** Is this colour + accessory open at `level`? */
export function isLookUnlockedAt(
  level: number,
  look: { color: string; accessory: string },
): boolean {
  return (
    (unlockedColors(level) as string[]).includes(look.color) &&
    (unlockedAccessories(level) as string[]).includes(look.accessory)
  )
}

/** Items that become available when going from `fromXp` to `toXp`. */
export function newUnlocks(fromXp: number, toXp: number): Unlockable[] {
  const from = levelForXp(fromXp)
  const to = levelForXp(toXp)
  if (to <= from) return []
  return [
    ...AVATAR_COLORS.filter((c) => COLOR_UNLOCKS[c] > from && COLOR_UNLOCKS[c] <= to).map(
      (id): Unlockable => ({ kind: 'color', id }),
    ),
    ...ACCESSORIES.filter((a) => ACCESSORY_UNLOCKS[a] > from && ACCESSORY_UNLOCKS[a] <= to).map(
      (id): Unlockable => ({ kind: 'accessory', id }),
    ),
  ]
}

/** The closest still-locked item and the level that unlocks it; null once everything is open. */
export function nextUnlock(level: number): (Unlockable & { level: number }) | null {
  const locked = [
    ...Object.entries(ACCESSORY_UNLOCKS).map(([id, l]): Unlockable & { level: number } => ({
      kind: 'accessory',
      id,
      level: l,
    })),
    ...Object.entries(COLOR_UNLOCKS).map(([id, l]): Unlockable & { level: number } => ({
      kind: 'color',
      id,
      level: l,
    })),
  ].filter((u) => u.level > level)
  return locked.sort((a, b) => a.level - b.level)[0] ?? null
}

/**
 * Each player's `SessionResult` from the final scores (1-based rank, ties share a rank, the same
 * rule as the scoreboard's `rankPlayers`).
 */
export function sessionResults(
  players: readonly { id: string; score: number }[],
  rounds: number,
): Map<string, SessionResult> {
  const sorted = [...players].sort((a, b) => b.score - a.score)
  const out = new Map<string, SessionResult>()
  let rank = 0
  sorted.forEach((p, i) => {
    if (i === 0 || p.score !== sorted[i - 1]?.score) rank = i + 1
    out.set(p.id, { rounds, score: p.score, rank, players: sorted.length })
  })
  return out
}
