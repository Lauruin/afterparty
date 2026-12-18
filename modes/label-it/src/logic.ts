import {
  type AnswerLogEntry,
  blockOf,
  type Item,
  partialCredit,
  type Rng,
  type ScoreEvent,
  slideInfo,
} from '@afterparty/engine'
import type { PackRuntime } from '@afterparty/pack-schema'

/** Label It rules (docs/game-modes.md#label-it). */

export const STUDY_MS = 5000
export const ASSIGN_MS = 40_000
export const REVEAL_MS = 8000

type BBox = [number, number, number, number]

export interface LabelTask {
  itemId: string
  slide: number
  aspect: number
  explanation: string
  /** Hidden blocks in reading order; slot n (1-based) = slots[n-1]. */
  slots: { bbox: BBox; fontSize: number; text: string }[]
  /** Chips shown to players: hidden texts + distractors, shuffled. */
  chips: string[]
  /** chipIndex of the correct text per slot (secret until reveal). */
  solution: number[]
}

export interface Assignment {
  /** slot index → chip index (or null). */
  slots: (number | null)[]
  submittedAt: number | null
}

export interface LabelResult {
  fraction: number
  points: number
  correctSlots: boolean[]
}

export interface LabelState {
  tasks: LabelTask[]
  index: number
  shownAt: number
  limitMs: number
  assignments: Record<string, Assignment>
  results: Record<string, LabelResult> | null
}

export function buildTask(item: Item, pack: PackRuntime, rng: Rng): LabelTask | null {
  if (item.type !== 'label') return null
  const slots = item.hiddenBlockIds
    .map((id) => blockOf(pack, item.slide, id))
    .filter((b): b is NonNullable<typeof b> => b !== undefined)
    .map((b) => ({ bbox: b.bbox as BBox, fontSize: b.fontSize, text: b.text }))
  if (slots.length === 0) return null
  const texts = [...slots.map((s) => s.text), ...item.distractorLabels]
  const order = rng.shuffle(texts.map((_, i) => i))
  const chips = order.map((i) => texts[i] as string)
  const solution = slots.map((_, slotIdx) => order.indexOf(slotIdx))
  return {
    itemId: item.id,
    slide: item.slide,
    aspect: slideInfo(pack, item.slide).aspect,
    explanation: item.explanation,
    slots,
    chips,
    solution,
  }
}

export function createState(items: readonly Item[], pack: PackRuntime, rng: Rng): LabelState {
  return {
    tasks: items.map((i) => buildTask(i, pack, rng)).filter((t): t is LabelTask => t !== null),
    index: 0,
    shownAt: 0,
    limitMs: 0,
    assignments: {},
    results: null,
  }
}

export function startTask(s: LabelState, index: number): void {
  s.index = index
  s.shownAt = 0
  s.limitMs = 0
  s.assignments = {}
  s.results = null
}

export function openAssign(s: LabelState, now: number, limitMs: number): void {
  s.shownAt = now
  s.limitMs = limitMs
}

function assignmentOf(s: LabelState, playerId: string): Assignment | null {
  const task = s.tasks[s.index]
  if (!task) return null
  let a = s.assignments[playerId]
  if (!a) {
    a = { slots: task.slots.map(() => null), submittedAt: null }
    s.assignments[playerId] = a
  }
  return a
}

/** Put chip `chip` into `slot` (null clears the slot). A chip can be in one slot only. */
export function assign(
  s: LabelState,
  playerId: string,
  slot: number,
  chip: number | null,
): boolean {
  const task = s.tasks[s.index]
  if (!task || s.shownAt === 0 || s.results) return false
  if (!Number.isInteger(slot) || slot < 0 || slot >= task.slots.length) return false
  if (chip !== null && (!Number.isInteger(chip) || chip < 0 || chip >= task.chips.length))
    return false
  const a = assignmentOf(s, playerId)
  if (!a || a.submittedAt !== null) return false
  if (chip !== null) a.slots = a.slots.map((c) => (c === chip ? null : c))
  a.slots[slot] = chip
  return true
}

export function submit(s: LabelState, playerId: string, now: number): boolean {
  if (s.shownAt === 0 || s.results) return false
  const a = assignmentOf(s, playerId)
  if (!a || a.submittedAt !== null) return false
  a.submittedAt = now
  return true
}

export function allSubmitted(s: LabelState, connected: readonly string[]): boolean {
  return connected.length > 0 && connected.every((id) => s.assignments[id]?.submittedAt != null)
}

export interface ScoreOutput {
  events: ScoreEvent[]
  log: Omit<AnswerLogEntry, 'roundIndex' | 'modeId'>[]
}

/** Partial credit (architecture §7.3); unsubmitted assignments count as they are. */
export function scoreTask(
  s: LabelState,
  participants: readonly string[],
  now: number,
): ScoreOutput {
  const task = s.tasks[s.index]
  const out: ScoreOutput = { events: [], log: [] }
  if (!task || s.results) return out
  const results: Record<string, LabelResult> = {}
  const ids = new Set([...participants, ...Object.keys(s.assignments)])
  for (const id of ids) {
    const a = s.assignments[id]
    const correctSlots = task.solution.map((chip, i) => a?.slots[i] === chip)
    const right = correctSlots.filter(Boolean).length
    const fraction = task.slots.length > 0 ? right / task.slots.length : 0
    const elapsed = a?.submittedAt != null ? a.submittedAt - s.shownAt : s.limitMs
    const points = partialCredit({
      fraction,
      allCorrect: right === task.slots.length,
      elapsedMs: elapsed,
      limitMs: s.limitMs,
    })
    results[id] = { fraction, points, correctSlots }
    if (points > 0)
      out.events.push({ playerId: id, points, reason: 'partial', itemId: task.itemId })
    out.log.push({
      itemId: task.itemId,
      playerId: id,
      answer: a ? a.slots : null,
      correct: null,
      fraction,
      elapsedMs: a?.submittedAt != null ? elapsed : null,
      points,
      at: a?.submittedAt ?? now,
    })
  }
  s.results = results
  return out
}

export interface LabelView {
  index: number
  total: number
  slide: number
  aspect: number
  slots: { bbox: BBox; fontSize: number }[]
  chips: string[]
  submitted: number
  reveal: {
    solution: number[]
    /** Players with the right chip per slot. */
    correctPerSlot: number[]
    players: number
    explanation: string
  } | null
}

export function publicView(s: LabelState, phase: string): LabelView | null {
  const task = s.tasks[s.index]
  if (!task) return null
  const revealed = phase === 'reveal' && s.results !== null
  const results = Object.values(s.results ?? {})
  return {
    index: s.index,
    total: s.tasks.length,
    slide: task.slide,
    aspect: task.aspect,
    slots: task.slots.map(({ bbox, fontSize }) => ({ bbox, fontSize })),
    chips: phase === 'study' ? [] : task.chips,
    submitted: Object.values(s.assignments).filter((a) => a.submittedAt !== null).length,
    reveal: revealed
      ? {
          solution: task.solution,
          correctPerSlot: task.slots.map((_, i) => results.filter((r) => r.correctSlots[i]).length),
          players: results.length,
          explanation: task.explanation,
        }
      : null,
  }
}

export interface LabelPrivate {
  index: number
  slots: (number | null)[]
  submitted: boolean
  result: LabelResult | null
}

export function privateView(s: LabelState, phase: string, playerId: string): LabelPrivate {
  const task = s.tasks[s.index]
  const a = s.assignments[playerId]
  return {
    index: s.index,
    slots: a?.slots ?? task?.slots.map(() => null) ?? [],
    submitted: a?.submittedAt != null,
    result: phase === 'reveal' ? (s.results?.[playerId] ?? null) : null,
  }
}
