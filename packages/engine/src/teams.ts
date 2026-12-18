import type { Rng } from './rng.ts'

/** Team ids and their stick-figure colours (Okabe–Ito, colour-blind-safe; T4.6). */
export const TEAM_COLORS = [
  '#E69F00',
  '#56B4E9',
  '#009E73',
  '#CC79A7',
  '#D55E00',
  '#0072B2',
  '#F0E442',
  '#000000',
] as const

export const TEAM_MIN = 3
export const TEAM_MAX = 5

export function teamId(index: number): string {
  return `t${index + 1}`
}

export function teamColor(team: string): string {
  const n = Number(team.slice(1)) - 1
  return TEAM_COLORS[Number.isInteger(n) && n >= 0 ? n % TEAM_COLORS.length : 0] ?? '#000000'
}

/**
 * Splits players into teams of 3 to 5 (as even as possible, shuffled). Returns playerId → team id.
 * Fewer than 2 × TEAM_MIN players → one team per player would be silly, so everyone is in `t1`.
 */
export function splitTeams(playerIds: readonly string[], rng: Rng): Record<string, string> {
  const ids = rng.shuffle(playerIds)
  const out: Record<string, string> = {}
  if (ids.length < 2 * TEAM_MIN) {
    for (const id of ids) out[id] = teamId(0)
    return out
  }
  // Fewest teams that keep everyone at ≤ TEAM_MAX; sizes differ by at most 1.
  const count = Math.ceil(ids.length / TEAM_MAX)
  ids.forEach((id, i) => {
    out[id] = teamId(i % count)
  })
  return out
}

/** A late joiner goes to the smallest team. */
export function smallestTeam(assignment: Readonly<Record<string, string>>): string {
  const sizes = new Map<string, number>()
  for (const t of Object.values(assignment)) sizes.set(t, (sizes.get(t) ?? 0) + 1)
  let best = teamId(0)
  let bestSize = Number.POSITIVE_INFINITY
  for (const [t, n] of [...sizes.entries()].sort()) {
    if (n < bestSize) {
      best = t
      bestSize = n
    }
  }
  return best
}

/** Members of one owner id: a team id groups its players, a player id stands for itself. */
export function membersOf(owner: string, teams: Readonly<Record<string, string>>): string[] {
  const members = Object.entries(teams)
    .filter(([, t]) => t === owner)
    .map(([id]) => id)
  return members.length > 0 ? members : [owner]
}
