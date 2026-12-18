import {
  type AnswerLogEntry,
  type Item,
  longestIncreasingSubsequence,
  partialCredit,
  type Rng,
  type ScoreEvent,
} from '@afterparty/engine'

/** Put in Order rules (docs/game-modes.md#put-in-order). */

export const READ_MS = 4000
export const ORDER_MS = 35_000
export const REVEAL_MS = 8000

export interface OrderTask {
  itemId: string
  prompt: string
  explanation: string
  slide: number | null
  /** Steps in display (shuffled) order. */
  cards: string[]
  /** Correct position of each card (secret until reveal). */
  rank: number[]
}

export interface OrderAnswer {
  /** Card indices in the order the player tapped them. */
  order: number[]
  submittedAt: number | null
}

export interface OrderResult {
  fraction: number
  points: number
  perfect: boolean
}

export interface OrderState {
  tasks: OrderTask[]
  index: number
  shownAt: number
  limitMs: number
  answers: Record<string, OrderAnswer>
  results: Record<string, OrderResult> | null
}

export function buildTask(item: Item, rng: Rng): OrderTask | null {
  if (item.type !== 'ordering') return null
  const n = item.steps.length
  let order = rng.shuffle(Array.from({ length: n }, (_, i) => i))
  // Never show the steps already in the right order.
  if (n > 1 && order.every((x, i) => x === i)) order = [...order.slice(1), order[0] as number]
  return {
    itemId: item.id,
    prompt: item.prompt,
    explanation: item.explanation,
    slide: item.slideRefs[0] ?? null,
    cards: order.map((i) => item.steps[i] as string),
    rank: order,
  }
}

export function createState(items: readonly Item[], rng: Rng): OrderState {
  return {
    tasks: items.map((i) => buildTask(i, rng)).filter((t): t is OrderTask => t !== null),
    index: 0,
    shownAt: 0,
    limitMs: 0,
    answers: {},
    results: null,
  }
}

export function startTask(s: OrderState, index: number): void {
  s.index = index
  s.shownAt = 0
  s.limitMs = 0
  s.answers = {}
  s.results = null
}

export function openOrder(s: OrderState, now: number, limitMs: number): void {
  s.shownAt = now
  s.limitMs = limitMs
}

/** Replaces the player's whole order (tap order, undo and reset happen on the phone). */
export function setOrder(
  s: OrderState,
  playerId: string,
  order: readonly number[],
  submitNow: boolean,
  now: number,
): boolean {
  const task = s.tasks[s.index]
  if (!task || s.shownAt === 0 || s.results) return false
  const prev = s.answers[playerId]
  if (prev?.submittedAt != null) return false
  const n = task.cards.length
  if (order.length > n || new Set(order).size !== order.length) return false
  if (order.some((c) => !Number.isInteger(c) || c < 0 || c >= n)) return false
  if (submitNow && order.length !== n) return false
  s.answers[playerId] = { order: [...order], submittedAt: submitNow ? now : null }
  return true
}

export function allSubmitted(s: OrderState, connected: readonly string[]): boolean {
  return connected.length > 0 && connected.every((id) => s.answers[id]?.submittedAt != null)
}

/** Fraction = longest correctly ordered subsequence / steps (game-modes.md). */
export function orderFraction(task: OrderTask, order: readonly number[]): number {
  if (task.cards.length === 0) return 0
  return longestIncreasingSubsequence(order.map((c) => task.rank[c] ?? -1)) / task.cards.length
}

export interface ScoreOutput {
  events: ScoreEvent[]
  log: Omit<AnswerLogEntry, 'roundIndex' | 'modeId'>[]
}

export function scoreTask(
  s: OrderState,
  participants: readonly string[],
  now: number,
): ScoreOutput {
  const task = s.tasks[s.index]
  const out: ScoreOutput = { events: [], log: [] }
  if (!task || s.results) return out
  const results: Record<string, OrderResult> = {}
  for (const id of new Set([...participants, ...Object.keys(s.answers)])) {
    const a = s.answers[id]
    const fraction = a ? orderFraction(task, a.order) : 0
    const perfect = fraction >= 1
    const elapsed = a?.submittedAt != null ? a.submittedAt - s.shownAt : s.limitMs
    const points = partialCredit({
      fraction,
      allCorrect: perfect,
      elapsedMs: elapsed,
      limitMs: s.limitMs,
    })
    results[id] = { fraction, points, perfect }
    if (points > 0)
      out.events.push({ playerId: id, points, reason: 'partial', itemId: task.itemId })
    out.log.push({
      itemId: task.itemId,
      playerId: id,
      answer: a ? a.order : null,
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

export interface OrderView {
  index: number
  total: number
  prompt: string
  slide: number | null
  cards: string[]
  submitted: number
  reveal: { rank: number[]; perfect: number; players: number; explanation: string } | null
}

export function publicView(s: OrderState, phase: string): OrderView | null {
  const task = s.tasks[s.index]
  if (!task) return null
  const results = Object.values(s.results ?? {})
  return {
    index: s.index,
    total: s.tasks.length,
    prompt: task.prompt,
    slide: task.slide,
    cards: task.cards,
    submitted: Object.values(s.answers).filter((a) => a.submittedAt !== null).length,
    reveal:
      phase === 'reveal' && s.results
        ? {
            rank: task.rank,
            perfect: results.filter((r) => r.perfect).length,
            players: results.length,
            explanation: task.explanation,
          }
        : null,
  }
}

export interface OrderPrivate {
  index: number
  order: number[]
  submitted: boolean
  result: OrderResult | null
}

export function privateView(s: OrderState, phase: string, playerId: string): OrderPrivate {
  const a = s.answers[playerId]
  return {
    index: s.index,
    order: a?.order ?? [],
    submitted: a?.submittedAt != null,
    result: phase === 'reveal' ? (s.results?.[playerId] ?? null) : null,
  }
}
