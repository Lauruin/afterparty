import {
  type AnswerLogEntry,
  blockOf,
  boostCorrect,
  createPowerUpUse,
  type Item,
  type PowerUpId,
  type PowerUpStatus,
  type PowerUpUse,
  powerUpStatus,
  type Rng,
  type ScoreEvent,
  scoreCorrect,
  slideInfo,
  streakAfterMiss,
} from '@afterparty/engine'
import type { PackRuntime } from '@afterparty/pack-schema'

/** Spot the Mistake rules (docs/game-modes.md#spot-the-mistake). */

export const LOOK_MS = 25_000
export const REVEAL_MS = 8000
export const LETTERS = ['A', 'B', 'C', 'D', 'E'] as const

type BBox = [number, number, number, number]

export interface Mark {
  letter: string
  bbox: BBox
  fontSize: number
  /** Text shown in the "marker correction" box: `altered` for the target, original for decoys. */
  text: string
}

export interface SpotTask {
  itemId: string
  slide: number
  aspect: number
  marks: Mark[]
  /** Index of the altered mark (secret until reveal). */
  target: number
  original: string
  explanation: string
}

export interface Pick {
  mark: number
  elapsedMs: number
  at: number
}

export interface SpotState {
  tasks: SpotTask[]
  index: number
  shownAt: number
  limitMs: number
  picks: Record<string, Pick>
  streak: Record<string, number>
  results: {
    counts: number[]
    points: Record<string, number>
    correct: Record<string, boolean>
    /** Power-up that fired on this task per player (private). */
    powerUp: Record<string, PowerUpId>
  } | null
  /** Shield / double held this round (T6.2). PRIVATE. */
  powerUps: PowerUpUse
}

/** Power-ups that work here (T6.2): no options to halve, so no fifty-fifty. */
export const SUPPORTED_POWER_UPS: PowerUpId[] = ['shield', 'double']

export function buildTask(item: Item, pack: PackRuntime, rng: Rng): SpotTask | null {
  if (item.type !== 'spotError') return null
  const ids = rng.shuffle([item.targetBlockId, ...item.decoyBlockIds.slice(0, LETTERS.length - 1)])
  const marks: Mark[] = []
  let target = -1
  for (const id of ids) {
    const b = blockOf(pack, item.slide, id)
    if (!b) continue
    if (id === item.targetBlockId) target = marks.length
    marks.push({
      letter: LETTERS[marks.length] as string,
      bbox: b.bbox as BBox,
      fontSize: b.fontSize,
      text: id === item.targetBlockId ? item.altered : b.text,
    })
  }
  if (target < 0 || marks.length < 2) return null
  return {
    itemId: item.id,
    slide: item.slide,
    aspect: slideInfo(pack, item.slide).aspect,
    marks,
    target,
    original: item.original,
    explanation: item.explanation,
  }
}

export function createState(
  items: readonly Item[],
  pack: PackRuntime,
  rng: Rng,
  powerUps: Readonly<Record<string, PowerUpId>> = {},
): SpotState {
  return {
    powerUps: createPowerUpUse(powerUps),
    tasks: items.map((i) => buildTask(i, pack, rng)).filter((t): t is SpotTask => t !== null),
    index: 0,
    shownAt: 0,
    limitMs: 0,
    picks: {},
    streak: {},
    results: null,
  }
}

export function startTask(s: SpotState, index: number, now: number, limitMs: number): void {
  s.index = index
  s.picks = {}
  s.results = null
  s.shownAt = now
  s.limitMs = limitMs
}

export function pick(s: SpotState, playerId: string, mark: number, now: number): boolean {
  const task = s.tasks[s.index]
  if (!task || s.shownAt === 0 || s.results || s.picks[playerId]) return false
  if (!Number.isInteger(mark) || mark < 0 || mark >= task.marks.length) return false
  s.picks[playerId] = {
    mark,
    elapsedMs: Math.min(Math.max(now - s.shownAt, 0), s.limitMs),
    at: now,
  }
  return true
}

export function allPicked(s: SpotState, connected: readonly string[]): boolean {
  return connected.length > 0 && connected.every((id) => s.picks[id] !== undefined)
}

export interface ScoreOutput {
  events: ScoreEvent[]
  log: Omit<AnswerLogEntry, 'roundIndex' | 'modeId'>[]
}

/** Standard speed scoring (architecture §7.3). */
export function scoreTask(s: SpotState, participants: readonly string[], now: number): ScoreOutput {
  const task = s.tasks[s.index]
  const out: ScoreOutput = { events: [], log: [] }
  if (!task || s.results) return out
  const counts = task.marks.map(() => 0)
  const points: Record<string, number> = {}
  const correct: Record<string, boolean> = {}
  const powerUp: Record<string, PowerUpId> = {}
  for (const id of new Set([...participants, ...Object.keys(s.picks)])) {
    const p = s.picks[id]
    if (p) counts[p.mark] = (counts[p.mark] ?? 0) + 1
    const ok = p !== undefined && p.mark === task.target
    correct[id] = ok
    if (ok) {
      const streak = (s.streak[id] ?? 0) + 1
      s.streak[id] = streak
      const boosted = boostCorrect(
        s.powerUps,
        id,
        scoreCorrect({ elapsedMs: p.elapsedMs, limitMs: s.limitMs, streak }),
      )
      if (boosted.used) powerUp[id] = boosted.used
      points[id] = boosted.points
      out.events.push({ playerId: id, points: points[id], reason: 'correct', itemId: task.itemId })
    } else {
      const kept = streakAfterMiss(s.powerUps, id, s.streak[id] ?? 0)
      if (kept.used) powerUp[id] = kept.used
      s.streak[id] = kept.streak
    }
    out.log.push({
      itemId: task.itemId,
      playerId: id,
      answer: p ? p.mark : null,
      correct: ok,
      elapsedMs: p ? p.elapsedMs : null,
      points: points[id] ?? 0,
      at: p ? p.at : now,
    })
  }
  s.results = { counts, points, correct, powerUp }
  return out
}

export interface SpotView {
  index: number
  total: number
  slide: number
  aspect: number
  marks: Mark[]
  picked: number
  reveal: { target: number; original: string; counts: number[]; explanation: string } | null
}

export function publicView(s: SpotState, phase: string): SpotView | null {
  const task = s.tasks[s.index]
  if (!task) return null
  return {
    index: s.index,
    total: s.tasks.length,
    slide: task.slide,
    aspect: task.aspect,
    marks: task.marks,
    picked: Object.keys(s.picks).length,
    reveal:
      phase === 'reveal' && s.results
        ? {
            target: task.target,
            original: task.original,
            counts: s.results.counts,
            explanation: task.explanation,
          }
        : null,
  }
}

export interface SpotPrivate {
  index: number
  mark: number | null
  powerUp: PowerUpStatus | null
  result: { correct: boolean; points: number; powerUp: PowerUpId | null } | null
}

export function privateView(s: SpotState, phase: string, playerId: string): SpotPrivate {
  const p = s.picks[playerId]
  return {
    index: s.index,
    mark: p ? p.mark : null,
    powerUp: powerUpStatus(s.powerUps, playerId),
    result:
      phase === 'reveal' && s.results
        ? {
            correct: s.results.correct[playerId] === true,
            points: s.results.points[playerId] ?? 0,
            powerUp: s.results.powerUp[playerId] ?? null,
          }
        : null,
  }
}
