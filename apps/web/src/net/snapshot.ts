import type { PlayerSnap } from '@afterparty/theme'

/** Plain copy of the synced GameState (architecture §4). */
export interface GameSnapshot {
  code: string
  packSlug: string
  phase: string
  locked: boolean
  paused: boolean
  /** Live pace (T7.16): multiplier on the time limits, 1 = normal. */
  pace: number
  roundIndex: number
  roundCount: number
  modeId: string
  modePhase: string
  phaseEndsAt: number
  modeView: string
  planView: string
  /** Id of the sprite pack for this session ('' = stick figures). */
  spritePack: string
  /** Theme id of the session ('' = default; parsed with `parseThemeId`). */
  theme: string
  players: PlayerSnap[]
}

function str(v: unknown): string {
  return typeof v === 'string' ? v : ''
}
function num(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : 0
}

/** Converts `room.state.toJSON()` into a snapshot (players as an array in join order). */
export function toSnapshot(json: unknown): GameSnapshot {
  const s = (json ?? {}) as Record<string, unknown>
  const playersObj = (s.players ?? {}) as Record<string, Record<string, unknown>>
  const players: PlayerSnap[] = Object.values(playersObj).map((p) => ({
    id: str(p.id),
    name: str(p.name),
    avatar: str(p.avatar),
    score: num(p.score),
    connected: p.connected === true,
    team: str(p.team),
    drawn: num(p.drawn),
    drawnKind: str(p.drawnKind),
    coins: num(p.coins),
    level: num(p.level),
  }))
  return {
    code: str(s.code),
    packSlug: str(s.packSlug),
    phase: str(s.phase) || 'lobby',
    locked: s.locked === true,
    paused: s.paused === true,
    pace: num(s.pace) || 1,
    roundIndex: num(s.roundIndex),
    roundCount: num(s.roundCount),
    modeId: str(s.modeId),
    modePhase: str(s.modePhase),
    phaseEndsAt: num(s.phaseEndsAt),
    modeView: str(s.modeView),
    planView: str(s.planView),
    spritePack: str(s.spritePack),
    theme: str(s.theme),
    players,
  }
}

export function parseJson<T>(s: string): T | null {
  if (!s) return null
  try {
    return JSON.parse(s) as T
  } catch {
    return null
  }
}

export function slideUrl(
  packSlug: string,
  slide: number,
  size: 'large' | 'small' = 'large',
): string {
  const n = String(slide).padStart(3, '0')
  return `/packs/${encodeURIComponent(packSlug)}/slides/${n}.${size === 'large' ? 'png' : 'webp'}`
}
