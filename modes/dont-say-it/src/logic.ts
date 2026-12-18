import {
  type AnswerLogEntry,
  allSolved,
  type GuessResult,
  type GuessTurn,
  guesserPoints,
  type Item,
  nextPerformer,
  performerPoints,
  type Rng,
  type ScoreEvent,
  startGuessTurn,
  submitGuess,
} from '@afterparty/engine'

/** Don't Say It rules (docs/game-modes.md#dont-say-it). */

export const READY_MS = 5000
export const EXPLAIN_MS = 45_000
export const REVEAL_MS = 6000
/** Presenter "Buzz!" for a taboo violation (remote). */
export const BUZZ_PENALTY = -500
/** The director plans min(players, 5) items; more items than that are dropped. */
export const MAX_TURNS = 5

export interface TermTask {
  itemId: string
  word: string
  answers: string[]
  taboo: string[]
  explanation: string
  slide: number
}

export interface DontState {
  tasks: TermTask[]
  index: number
  explainer: string | null
  performed: string[]
  turn: GuessTurn | null
  /** Last private guess feedback per player (cleared each turn). */
  feedback: Record<string, { result: GuessResult; n: number }>
  buzzes: number
  results: { points: Record<string, number> } | null
}

export function buildTask(item: Item): TermTask | null {
  if (item.type !== 'term') return null
  return {
    itemId: item.id,
    word: item.word,
    answers: [item.word, ...item.acceptedAnswers],
    taboo: [...item.taboo],
    explanation: item.explanation,
    slide: item.slideRefs[0] ?? 1,
  }
}

export function createState(items: readonly Item[], playerCount: number): DontState {
  const tasks = items.map(buildTask).filter((t): t is TermTask => t !== null)
  return {
    tasks: tasks.slice(0, Math.max(1, Math.min(MAX_TURNS, playerCount, tasks.length))),
    index: 0,
    explainer: null,
    performed: [],
    turn: null,
    feedback: {},
    buzzes: 0,
    results: null,
  }
}

/** `ready`: pick the explainer for item `index`. */
export function startReady(s: DontState, index: number, connected: readonly string[], rng: Rng) {
  s.index = index
  s.turn = null
  s.feedback = {}
  s.buzzes = 0
  s.results = null
  s.explainer = nextPerformer(connected, s.performed, rng)
  if (s.explainer) s.performed.push(s.explainer)
}

export function startExplain(s: DontState, now: number, limitMs: number): void {
  const task = s.tasks[s.index]
  if (!task || !s.explainer) return
  s.turn = startGuessTurn(s.explainer, task.answers, now, limitMs)
}

export function guess(s: DontState, playerId: string, raw: unknown, now: number): GuessResult {
  if (!s.turn || s.results) return 'ignored'
  const r = submitGuess(s.turn, playerId, raw, now)
  if (r !== 'ignored') s.feedback[playerId] = { result: r, n: (s.feedback[playerId]?.n ?? 0) + 1 }
  return r
}

export function buzz(s: DontState): void {
  if (s.turn && !s.results) s.buzzes++
}

export function explainDone(s: DontState, connected: readonly string[]): boolean {
  return s.turn !== null && allSolved(s.turn, connected)
}

export interface ScoreOutput {
  events: ScoreEvent[]
  log: Omit<AnswerLogEntry, 'roundIndex' | 'modeId'>[]
}

/** Guessers 1000 × (1 − elapsed/limit), ≥ 300; explainer +200 per solver (≤ 2000), −500 per buzz. */
export function scoreTurn(s: DontState, participants: readonly string[], now: number): ScoreOutput {
  const task = s.tasks[s.index]
  const turn = s.turn
  const points: Record<string, number> = {}
  const out: ScoreOutput = { events: [], log: [] }
  if (!task) return out
  for (const solve of turn?.solves ?? []) {
    const p = guesserPoints(solve.elapsedMs, turn?.limitMs ?? EXPLAIN_MS)
    points[solve.playerId] = p
    out.events.push({ playerId: solve.playerId, points: p, reason: 'correct', itemId: task.itemId })
  }
  if (s.explainer) {
    const p = performerPoints(turn?.solves.length ?? 0) + BUZZ_PENALTY * s.buzzes
    points[s.explainer] = p
    if (p !== 0)
      out.events.push({ playerId: s.explainer, points: p, reason: 'explain', itemId: task.itemId })
  }
  for (const id of participants) {
    if (id === s.explainer) continue
    const solve = turn?.solves.find((x) => x.playerId === id)
    out.log.push({
      itemId: task.itemId,
      playerId: id,
      answer: solve ? 'solved' : null,
      correct: solve !== undefined,
      elapsedMs: solve ? solve.elapsedMs : null,
      points: points[id] ?? 0,
      at: solve?.at ?? now,
    })
  }
  s.results = { points }
  return out
}

// ------------------------------------------------------------------------------ views

export interface DontView {
  index: number
  total: number
  explainer: string | null
  /** Player ids in solve order (names are public; the word is not). */
  solvers: string[]
  buzzes: number
  reveal: { word: string; taboo: string[]; explanation: string; slide: number } | null
}

export function publicView(s: DontState, phase: string): DontView | null {
  const task = s.tasks[s.index]
  if (!task) return null
  return {
    index: s.index,
    total: s.tasks.length,
    explainer: s.explainer,
    solvers: s.turn?.solves.map((x) => x.playerId) ?? [],
    buzzes: s.buzzes,
    reveal:
      phase === 'reveal'
        ? { word: task.word, taboo: task.taboo, explanation: task.explanation, slide: task.slide }
        : null,
  }
}

export type DontPrivate =
  | { index: number; role: 'explainer'; word: string | null; taboo: string[] | null }
  | {
      index: number
      role: 'guesser'
      solved: boolean
      last: GuessResult | null
      /** Increments with every guess so the phone can show repeated "wrong" feedback. */
      n: number
      points: number | null
    }

export function privateView(s: DontState, phase: string, playerId: string): DontPrivate {
  const task = s.tasks[s.index]
  if (playerId === s.explainer) {
    const show = phase === 'ready' || phase === 'explain'
    return {
      index: s.index,
      role: 'explainer',
      word: show && task ? task.word : null,
      taboo: show && task ? task.taboo : null,
    }
  }
  const fb = s.feedback[playerId]
  return {
    index: s.index,
    role: 'guesser',
    solved: s.turn?.solves.some((x) => x.playerId === playerId) ?? false,
    last: fb?.result ?? null,
    n: fb?.n ?? 0,
    points: phase === 'reveal' ? (s.results?.points[playerId] ?? 0) : null,
  }
}
