import type { AnswerLogEntry, Item } from '@afterparty/engine'

/** Where Do You Stand rules (docs/game-modes.md#where-do-you-stand). No scoring. */

export const PLACE_MS = 20_000
export const BUCKETS = 10

export interface OpinionTask {
  itemId: string
  statement: string
  leftLabel: string
  rightLabel: string
  discussionPrompt: string
  slide: number
}

export interface Placement {
  value: number
  elapsedMs: number
  at: number
}

export interface StandState {
  tasks: OpinionTask[]
  index: number
  shownAt: number
  limitMs: number
  /** 0..100 per player; editable until the phase ends, the last value counts. */
  values: Record<string, Placement>
  /** Players who pressed "lock in" (ends the phase early when everyone did). */
  locked: string[]
}

export function buildTask(item: Item): OpinionTask | null {
  if (item.type !== 'opinion') return null
  return {
    itemId: item.id,
    statement: item.statement,
    leftLabel: item.leftLabel,
    rightLabel: item.rightLabel,
    discussionPrompt: item.discussionPrompt,
    slide: item.slideRefs[0] ?? 1,
  }
}

export function createState(items: readonly Item[]): StandState {
  return {
    tasks: items.map(buildTask).filter((t): t is OpinionTask => t !== null),
    index: 0,
    shownAt: 0,
    limitMs: 0,
    values: {},
    locked: [],
  }
}

export function startTask(s: StandState, index: number, now: number, limitMs: number): void {
  s.index = index
  s.values = {}
  s.locked = []
  s.shownAt = now
  s.limitMs = limitMs
}

export function place(
  s: StandState,
  playerId: string,
  value: number,
  lock: boolean,
  now: number,
): boolean {
  if (!s.tasks[s.index] || s.locked.includes(playerId)) return false
  if (!Number.isFinite(value) || value < 0 || value > 100) return false
  s.values[playerId] = {
    value: Math.round(value),
    elapsedMs: Math.min(Math.max(now - s.shownAt, 0), s.limitMs),
    at: now,
  }
  if (lock) s.locked.push(playerId)
  return true
}

export function allLocked(s: StandState, connected: readonly string[]): boolean {
  return connected.length > 0 && connected.every((id) => s.locked.includes(id))
}

/** Histogram over BUCKETS equal buckets plus the average (null without placements). */
export function histogram(values: readonly number[]): {
  buckets: number[]
  average: number | null
} {
  const buckets = Array<number>(BUCKETS).fill(0)
  for (const v of values) {
    const b = Math.min(BUCKETS - 1, Math.floor((v / 100) * BUCKETS))
    buckets[b] = (buckets[b] ?? 0) + 1
  }
  const average = values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : null
  return { buckets, average }
}

/** Opinions are logged for the report with `correct: null` (no right or wrong). */
export function logTask(
  s: StandState,
  participants: readonly string[],
  now: number,
): Omit<AnswerLogEntry, 'roundIndex' | 'modeId'>[] {
  const task = s.tasks[s.index]
  if (!task) return []
  return participants.map((id) => {
    const v = s.values[id]
    return {
      itemId: task.itemId,
      playerId: id,
      answer: v ? v.value : null,
      correct: null,
      elapsedMs: v ? v.elapsedMs : null,
      points: 0,
      at: v?.at ?? now,
    }
  })
}

export interface StandView {
  index: number
  total: number
  statement: string
  leftLabel: string
  rightLabel: string
  placed: number
  /** Only in `show`: nobody sees where the room stands while placing (no herd effect). */
  show: {
    buckets: number[]
    average: number | null
    discussionPrompt: string
    slide: number
  } | null
}

export function publicView(s: StandState, phase: string): StandView | null {
  const task = s.tasks[s.index]
  if (!task) return null
  return {
    index: s.index,
    total: s.tasks.length,
    statement: task.statement,
    leftLabel: task.leftLabel,
    rightLabel: task.rightLabel,
    placed: Object.keys(s.values).length,
    show:
      phase === 'show'
        ? {
            ...histogram(Object.values(s.values).map((v) => v.value)),
            discussionPrompt: task.discussionPrompt,
            slide: task.slide,
          }
        : null,
  }
}

export interface StandPrivate {
  index: number
  value: number | null
  locked: boolean
}

export function privateView(s: StandState, _phase: string, playerId: string): StandPrivate {
  return {
    index: s.index,
    value: s.values[playerId]?.value ?? null,
    locked: s.locked.includes(playerId),
  }
}
