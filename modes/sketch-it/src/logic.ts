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
import { addChunk, type Drawing, type StrokeChunk, undoStroke } from '@afterparty/theme/strokes'

/** Sketch It rules (docs/game-modes.md#sketch-it). Guessing and scoring like dont-say-it. */

export const PICK_MS = 8000
export const DRAW_MS = 60_000
export const REVEAL_MS = 6000
/** Default number of drawers: min(players, 6). */
export const MAX_TURNS = 6
export const CHOICES = 3
/** Letter hints at these fractions of the draw time (30 s and 45 s of 60 s). */
export const HINT_AT = [0.5, 0.75] as const
export const HINT_MIN_LENGTH = 5

export interface TermOption {
  itemId: string
  word: string
  answers: string[]
  explanation: string
  slide: number
}

export interface SketchTurn {
  options: TermOption[]
}

export interface SketchState {
  turns: SketchTurn[]
  index: number
  drawer: string | null
  performed: string[]
  /** Index into the current turn's options, chosen by the drawer (or 0 at time-out). */
  chosen: number | null
  guess: GuessTurn | null
  drawing: Drawing
  feedback: Record<string, { result: GuessResult; n: number }>
  results: { points: Record<string, number> } | null
}

function toOption(item: Item): TermOption | null {
  if (item.type !== 'term') return null
  return {
    itemId: item.id,
    word: item.word,
    answers: [item.word, ...item.acceptedAnswers],
    explanation: item.explanation,
    slide: item.slideRefs[0] ?? 1,
  }
}

/** Turns of up to 3 term options each; drawable terms (drawability ≥ 2) first. */
export function createState(items: readonly Item[], playerCount: number): SketchState {
  const terms = items.filter((i) => i.type === 'term')
  const drawable = terms.filter((i) => i.type === 'term' && i.drawability >= 2)
  const pool = (drawable.length >= CHOICES ? drawable : terms)
    .map(toOption)
    .filter((o): o is TermOption => o !== null)
  const count = Math.max(1, Math.min(MAX_TURNS, playerCount, pool.length))
  // Disjoint slices: a term offered in one turn is never offered again (small pools give fewer options).
  const perTurn = Math.max(1, Math.min(CHOICES, Math.floor(pool.length / count)))
  const turns: SketchTurn[] = []
  for (let t = 0; t < count && t * perTurn < pool.length; t++) {
    turns.push({ options: pool.slice(t * perTurn, (t + 1) * perTurn) })
  }
  return {
    turns,
    index: 0,
    drawer: null,
    performed: [],
    chosen: null,
    guess: null,
    drawing: [],
    feedback: {},
    results: null,
  }
}

export function startPick(s: SketchState, index: number, connected: readonly string[], rng: Rng) {
  s.index = index
  s.chosen = null
  s.guess = null
  s.drawing = []
  s.feedback = {}
  s.results = null
  s.drawer = nextPerformer(connected, s.performed, rng)
  if (s.drawer) s.performed.push(s.drawer)
}

export function pickTerm(s: SketchState, playerId: string, option: number): boolean {
  const turn = s.turns[s.index]
  if (!turn || playerId !== s.drawer || s.chosen !== null || s.guess) return false
  if (!Number.isInteger(option) || option < 0 || option >= turn.options.length) return false
  s.chosen = option
  return true
}

export function current(s: SketchState): TermOption | null {
  return s.turns[s.index]?.options[s.chosen ?? 0] ?? null
}

export function startDraw(s: SketchState, now: number, limitMs: number): void {
  if (s.chosen === null) s.chosen = 0
  const term = current(s)
  if (!term || !s.drawer) return
  s.guess = startGuessTurn(s.drawer, term.answers, now, limitMs)
}

/** Drawer input. Returns false when refused (not the drawer, not drawing, caps). */
export function draw(
  s: SketchState,
  playerId: string,
  action: { type: 'chunk'; chunk: StrokeChunk } | { type: 'undo' } | { type: 'clear' },
): boolean {
  if (!s.guess || s.results || playerId !== s.drawer) return false
  if (action.type === 'chunk') return addChunk(s.drawing, action.chunk)
  if (action.type === 'undo') undoStroke(s.drawing)
  else s.drawing = []
  return true
}

export function guess(s: SketchState, playerId: string, raw: unknown, now: number): GuessResult {
  if (!s.guess || s.results) return 'ignored'
  const r = submitGuess(s.guess, playerId, raw, now)
  if (r !== 'ignored') s.feedback[playerId] = { result: r, n: (s.feedback[playerId]?.n ?? 0) + 1 }
  return r
}

export function drawDone(s: SketchState, connected: readonly string[]): boolean {
  return s.guess !== null && allSolved(s.guess, connected)
}

/** Stable pseudo-random letter positions for hints (from the item id). */
function hintOrder(word: string, seed: string): number[] {
  const letters = [...word].map((ch, i) => ({ ch, i })).filter((x) => /\p{L}|\p{N}/u.test(x.ch))
  let h = 2166136261
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return letters
    .map((x) => ({ i: x.i, k: (Math.imul(h ^ (x.i + 1), 2654435761) >>> 0) % 1000 }))
    .sort((a, b) => a.k - b.k)
    .map((x) => x.i)
}

/**
 * Word as blanks for the host: letters `_`, spaces and punctuation kept; one letter revealed at
 * 50 % and another at 75 % of the draw time (not for words shorter than 5 letters).
 */
export function hintPattern(
  word: string,
  seed: string,
  elapsedMs: number,
  limitMs: number,
): string {
  const chars = [...word]
  const letters = chars.filter((ch) => /\p{L}|\p{N}/u.test(ch)).length
  const f = limitMs > 0 ? elapsedMs / limitMs : 0
  const reveal = letters < HINT_MIN_LENGTH ? 0 : HINT_AT.filter((at) => f >= at).length
  const shown = new Set(hintOrder(word, seed).slice(0, reveal))
  return chars.map((ch, i) => (/\p{L}|\p{N}/u.test(ch) ? (shown.has(i) ? ch : '_') : ch)).join(' ')
}

export interface ScoreOutput {
  events: ScoreEvent[]
  log: Omit<AnswerLogEntry, 'roundIndex' | 'modeId'>[]
}

export function scoreTurn(
  s: SketchState,
  participants: readonly string[],
  now: number,
): ScoreOutput {
  const term = current(s)
  const turn = s.guess
  const out: ScoreOutput = { events: [], log: [] }
  const points: Record<string, number> = {}
  if (!term) return out
  for (const solve of turn?.solves ?? []) {
    const p = guesserPoints(solve.elapsedMs, turn?.limitMs ?? DRAW_MS)
    points[solve.playerId] = p
    out.events.push({ playerId: solve.playerId, points: p, reason: 'correct', itemId: term.itemId })
  }
  if (s.drawer) {
    const p = performerPoints(turn?.solves.length ?? 0)
    points[s.drawer] = p
    if (p > 0)
      out.events.push({ playerId: s.drawer, points: p, reason: 'draw', itemId: term.itemId })
  }
  for (const id of participants) {
    if (id === s.drawer) continue
    const solve = turn?.solves.find((x) => x.playerId === id)
    out.log.push({
      itemId: term.itemId,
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

export interface SketchView {
  index: number
  total: number
  drawer: string | null
  /** draw: the word as blanks with timed letter hints. */
  hint: string | null
  solvers: string[]
  strokes: number
  reveal: { word: string; explanation: string; slide: number } | null
}

export function publicView(s: SketchState, phase: string, now: number): SketchView | null {
  const turn = s.turns[s.index]
  if (!turn) return null
  const term = current(s)
  const g = s.guess
  return {
    index: s.index,
    total: s.turns.length,
    drawer: s.drawer,
    hint:
      phase === 'draw' && term && g
        ? hintPattern(term.word, term.itemId, now - g.startedAt, g.limitMs)
        : null,
    solvers: g?.solves.map((x) => x.playerId) ?? [],
    strokes: s.drawing.length,
    reveal:
      phase === 'reveal' && term
        ? { word: term.word, explanation: term.explanation, slide: term.slide }
        : null,
  }
}

export type SketchPrivate =
  | {
      index: number
      role: 'drawer'
      /** pick: the options; draw: only the chosen word. */
      options: string[] | null
      word: string | null
    }
  | {
      index: number
      role: 'guesser'
      solved: boolean
      last: GuessResult | null
      n: number
      points: number | null
    }

export function privateView(s: SketchState, phase: string, playerId: string): SketchPrivate {
  if (playerId === s.drawer) {
    const turn = s.turns[s.index]
    return {
      index: s.index,
      role: 'drawer',
      options: phase === 'pick' && turn ? turn.options.map((o) => o.word) : null,
      word: phase === 'draw' ? (current(s)?.word ?? null) : null,
    }
  }
  const fb = s.feedback[playerId]
  return {
    index: s.index,
    role: 'guesser',
    solved: s.guess?.solves.some((x) => x.playerId === playerId) ?? false,
    last: fb?.result ?? null,
    n: fb?.n ?? 0,
    points: phase === 'reveal' ? (s.results?.points[playerId] ?? 0) : null,
  }
}
