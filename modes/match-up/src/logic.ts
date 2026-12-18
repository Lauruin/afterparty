import {
  type AnswerLogEntry,
  type Item,
  partialCredit,
  type Rng,
  type ScoreEvent,
} from '@afterparty/engine'

/** Match Up rules (docs/game-modes.md#match-up). */

export const MATCH_MS = 35_000
export const REVEAL_MS = 8000

export interface MatchTask {
  itemId: string
  prompt: string
  lefts: string[]
  /** Right-hand texts in display order (shuffled, never the solved order). */
  rights: string[]
  /** solution[leftIndex] = index into `rights`. Secret until reveal. */
  solution: number[]
  explanation: string
  slide: number
}

export interface MatchAnswer {
  /** pairs[leftIndex] = right index or null. */
  pairs: (number | null)[]
  submittedAt: number | null
}

export interface MatchState {
  tasks: MatchTask[]
  index: number
  shownAt: number
  limitMs: number
  answers: Record<string, MatchAnswer>
  results: Record<string, { correct: number; points: number }> | null
}

export function buildTask(item: Item, rng: Rng): MatchTask | null {
  if (item.type !== 'matching') return null
  const n = item.pairs.length
  const ids = item.pairs.map((_, i) => i)
  let order = rng.shuffle(ids)
  // Never show the right column in the solved order.
  if (order.every((v, i) => v === i)) order = [...order.slice(1), order[0] as number]
  const rights = order.map((i) => item.pairs[i]?.right ?? '')
  const solution = ids.map((i) => order.indexOf(i))
  return {
    itemId: item.id,
    prompt: item.prompt,
    lefts: item.pairs.map((p) => p.left),
    rights,
    solution: n > 0 ? solution : [],
    explanation: item.explanation,
    slide: item.slideRefs[0] ?? 1,
  }
}

export function createState(items: readonly Item[], rng: Rng): MatchState {
  return {
    tasks: items.map((i) => buildTask(i, rng)).filter((t): t is MatchTask => t !== null),
    index: 0,
    shownAt: 0,
    limitMs: 0,
    answers: {},
    results: null,
  }
}

export function startTask(s: MatchState, index: number, now: number, limitMs: number): void {
  s.index = index
  s.answers = {}
  s.results = null
  s.shownAt = now
  s.limitMs = limitMs
}

/**
 * The phone sends the whole mapping after every tap (like put-in-order, D43). A right item can
 * be used once; invalid mappings are ignored. `submit` locks the answer.
 */
export function setPairs(
  s: MatchState,
  playerId: string,
  pairs: readonly (number | null)[],
  submit: boolean,
  now: number,
): boolean {
  const task = s.tasks[s.index]
  if (!task || s.results || s.answers[playerId]?.submittedAt != null) return false
  if (pairs.length !== task.lefts.length) return false
  const used = new Set<number>()
  for (const r of pairs) {
    if (r === null) continue
    if (!Number.isInteger(r) || r < 0 || r >= task.rights.length || used.has(r)) return false
    used.add(r)
  }
  s.answers[playerId] = { pairs: [...pairs], submittedAt: submit ? now : null }
  return true
}

export function allSubmitted(s: MatchState, connected: readonly string[]): boolean {
  return connected.length > 0 && connected.every((id) => s.answers[id]?.submittedAt != null)
}

export function correctCount(task: MatchTask, pairs: readonly (number | null)[]): number {
  return task.solution.reduce((n, r, i) => n + (pairs[i] === r ? 1 : 0), 0)
}

export interface ScoreOutput {
  events: ScoreEvent[]
  log: Omit<AnswerLogEntry, 'roundIndex' | 'modeId'>[]
}

/** Partial credit: fraction of correct pairs (architecture §7.3), speed bonus only when perfect. */
export function scoreTask(
  s: MatchState,
  participants: readonly string[],
  now: number,
): ScoreOutput {
  const task = s.tasks[s.index]
  const out: ScoreOutput = { events: [], log: [] }
  const results: Record<string, { correct: number; points: number }> = {}
  if (!task) return out
  const total = task.lefts.length
  for (const id of participants) {
    const a = s.answers[id]
    const correct = a ? correctCount(task, a.pairs) : 0
    const fraction = total > 0 ? correct / total : 0
    const elapsed = a?.submittedAt != null ? a.submittedAt - s.shownAt : s.limitMs
    const points = partialCredit({
      fraction,
      allCorrect: correct === total,
      elapsedMs: elapsed,
      limitMs: s.limitMs,
    })
    results[id] = { correct, points }
    if (points > 0)
      out.events.push({ playerId: id, points, reason: 'partial', itemId: task.itemId })
    const answered = a ? a.pairs.some((p) => p !== null) : false
    out.log.push({
      itemId: task.itemId,
      playerId: id,
      answer: a ? a.pairs : null,
      correct: correct === total,
      fraction,
      elapsedMs: answered ? Math.min(Math.max(elapsed, 0), s.limitMs) : null,
      points,
      at: a?.submittedAt ?? now,
    })
  }
  s.results = results
  return out
}

export interface MatchView {
  index: number
  total: number
  prompt: string
  lefts: string[]
  rights: string[]
  submitted: number
  reveal: {
    solution: number[]
    /** Per left item: how many players matched it correctly. */
    correctCounts: number[]
    explanation: string
    slide: number
  } | null
}

export function publicView(s: MatchState, phase: string): MatchView | null {
  const task = s.tasks[s.index]
  if (!task) return null
  return {
    index: s.index,
    total: s.tasks.length,
    prompt: task.prompt,
    lefts: task.lefts,
    rights: task.rights,
    submitted: Object.values(s.answers).filter((a) => a.submittedAt != null).length,
    reveal:
      phase === 'reveal' && s.results
        ? {
            solution: task.solution,
            correctCounts: task.solution.map(
              (r, i) => Object.values(s.answers).filter((a) => a.pairs[i] === r).length,
            ),
            explanation: task.explanation,
            slide: task.slide,
          }
        : null,
  }
}

export interface MatchPrivate {
  index: number
  pairs: (number | null)[] | null
  submitted: boolean
  result: { correct: number; total: number; points: number } | null
}

export function privateView(s: MatchState, phase: string, playerId: string): MatchPrivate {
  const task = s.tasks[s.index]
  const a = s.answers[playerId]
  const r = phase === 'reveal' ? s.results?.[playerId] : undefined
  return {
    index: s.index,
    pairs: a?.pairs ?? null,
    submitted: a?.submittedAt != null,
    result: r && task ? { correct: r.correct, total: task.lefts.length, points: r.points } : null,
  }
}
