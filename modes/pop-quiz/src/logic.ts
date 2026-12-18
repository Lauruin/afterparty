import {
  type AnswerLogEntry,
  allInPenalty,
  boostCorrect,
  type Confidence,
  confidenceCounts,
  createPowerUpUse,
  fiftyFiftyApplies,
  fiftyFiftyRemove,
  type Item,
  type PowerUpId,
  type PowerUpStatus,
  type PowerUpUse,
  powerUpStatus,
  publicQuestion,
  type Question,
  type Rng,
  type ScoreEvent,
  scoreCorrect,
  streakAfterMiss,
  toQuestion,
} from '@afterparty/engine'

/** Pop Quiz rules (docs/game-modes.md#pop-quiz) as plain functions on a mutable state. */

export const QUESTION_MS = 3000
export const ANSWER_MS = 20_000
export const ANSWER_TF_MS = 12_000
export const REVEAL_MS = 6000
export const REVEAL_ALL_WRONG_MS = 10_000
export const LEADERBOARD_MS = 4000
/** All-in (T6.3): time to pick 1×/2×/3× before each item (scaled by the time scale). */
export const WAGER_MS = 6000

export interface Answer {
  choice: number
  elapsedMs: number
  at: number
}

export interface ItemResult {
  correctIndex: number
  /** Answers per option. */
  counts: number[]
  /** Points per player for this item (only players who scored). */
  points: Record<string, number>
  correct: Record<string, boolean>
  allWrong: boolean
  /** Power-up that fired on this item per player (shield / double; private). */
  powerUp: Record<string, PowerUpId>
}

export interface PopQuizState {
  questions: Question[]
  index: number
  shownAt: number
  limitMs: number
  answers: Record<string, Answer>
  /** Consecutive correct answers per player within the round. */
  streak: Record<string, number>
  result: ItemResult | null
  phoneText: boolean
  /** All-in round (T6.3): a `wager` phase before each item. */
  allIn: boolean
  /** Concept name per question, shown while players wager ('' when unknown). */
  concepts: string[]
  /** All-in confidence per player for the current item (unpicked = 1×). */
  confidence: Record<string, Confidence>
  /** Power-ups held this round (T6.2). PRIVATE. */
  powerUps: PowerUpUse
  /** fifty-fifty: the two hidden wrong options per holder for the current item. PRIVATE. */
  removed: Record<string, number[]>
}

export interface StateOptions {
  phoneText?: boolean
  allIn?: boolean
  /** Concept id → name, for the all-in wager screen. */
  conceptName?: (id: string) => string | undefined
  powerUps?: Readonly<Record<string, PowerUpId>>
}

export function createState(items: readonly Item[], opts: StateOptions = {}): PopQuizState {
  const questions = items.map(toQuestion).filter((q): q is Question => q !== null)
  return {
    questions,
    index: 0,
    shownAt: 0,
    limitMs: 0,
    answers: {},
    streak: {},
    result: null,
    phoneText: opts.phoneText ?? false,
    allIn: opts.allIn ?? false,
    concepts: questions.map((q) => {
      for (const id of q.conceptIds) {
        const name = opts.conceptName?.(id)
        if (name) return name
      }
      return ''
    }),
    confidence: {},
    powerUps: createPowerUpUse(opts.powerUps),
    removed: {},
  }
}

/** Power-ups that work in a pop-quiz round with these items (T6.2). */
export function supportedPowerUps(items: readonly Item[]): PowerUpId[] {
  const questions = items.map(toQuestion).filter((q): q is Question => q !== null)
  const fifty = questions.some((q) => fiftyFiftyApplies(q.options.length))
  return fifty ? ['fifty-fifty', 'shield', 'double'] : ['shield', 'double']
}

export function current(s: PopQuizState): Question | undefined {
  return s.questions[s.index]
}

export function answerLimitMs(q: Question, timeScale = 1): number {
  return Math.round((q.kind === 'truefalse' ? ANSWER_TF_MS : ANSWER_MS) * timeScale)
}

/** Starts item `index`; with `rng`, deals fifty-fifty to its holders (forked per player + item). */
export function startItem(s: PopQuizState, index: number, rng?: Rng): void {
  s.index = index
  s.answers = {}
  s.result = null
  s.shownAt = 0
  s.limitMs = 0
  s.confidence = {}
  s.removed = {}
  const q = current(s)
  if (!q || !rng) return
  for (const [id, p] of Object.entries(s.powerUps.held)) {
    if (p !== 'fifty-fifty') continue
    const removed = fiftyFiftyRemove(
      q.options.length,
      q.correctIndex,
      rng.fork(`fifty:${id}:${q.itemId}`),
    )
    if (removed.length > 0) s.removed[id] = removed
  }
}

/** All-in pick for the current item; may change until the wager phase ends. */
export function pickConfidence(s: PopQuizState, playerId: string, c: Confidence): boolean {
  if (!s.allIn || !current(s) || s.shownAt !== 0) return false
  s.confidence[playerId] = c
  return true
}

export function allPicked(s: PopQuizState, connected: readonly string[]): boolean {
  return connected.length > 0 && connected.every((id) => s.confidence[id] !== undefined)
}

export function openAnswers(s: PopQuizState, now: number, limitMs: number): void {
  s.shownAt = now
  s.limitMs = limitMs
}

/** First submission is final. Returns false if ignored. */
export function submitAnswer(
  s: PopQuizState,
  playerId: string,
  choice: number,
  now: number,
): boolean {
  const q = current(s)
  if (!q || s.shownAt === 0 || s.result) return false
  if (!Number.isInteger(choice) || choice < 0 || choice >= q.options.length) return false
  if (s.answers[playerId]) return false
  if (s.removed[playerId]?.includes(choice)) return false
  const elapsedMs = Math.min(Math.max(now - s.shownAt, 0), s.limitMs)
  s.answers[playerId] = { choice, elapsedMs, at: now }
  return true
}

export function allAnswered(s: PopQuizState, connected: readonly string[]): boolean {
  return connected.length > 0 && connected.every((id) => s.answers[id] !== undefined)
}

export interface ScoreOutput {
  events: ScoreEvent[]
  log: Omit<AnswerLogEntry, 'roundIndex' | 'modeId'>[]
}

/** Scores the current item for `participants` (everyone in the room). */
export function scoreItem(
  s: PopQuizState,
  participants: readonly string[],
  now: number,
): ScoreOutput {
  const q = current(s)
  const out: ScoreOutput = { events: [], log: [] }
  if (!q || s.result) return out
  const counts = q.options.map(() => 0)
  const points: Record<string, number> = {}
  const correct: Record<string, boolean> = {}
  const powerUp: Record<string, PowerUpId> = {}
  let anyCorrect = false
  const ids = new Set([...participants, ...Object.keys(s.answers)])
  for (const id of ids) {
    const a = s.answers[id]
    if (a) counts[a.choice] = (counts[a.choice] ?? 0) + 1
    const ok = a !== undefined && a.choice === q.correctIndex
    correct[id] = ok
    const confidence = s.allIn ? (s.confidence[id] ?? 1) : 1
    if (ok) {
      anyCorrect = true
      const streak = (s.streak[id] ?? 0) + 1
      s.streak[id] = streak
      const base = scoreCorrect({
        elapsedMs: a.elapsedMs,
        limitMs: s.limitMs,
        streak,
        multiplier: confidence,
      })
      const boosted = boostCorrect(s.powerUps, id, base)
      if (boosted.used) powerUp[id] = boosted.used
      points[id] = boosted.points
      out.events.push({ playerId: id, points: boosted.points, reason: 'correct', itemId: q.itemId })
    } else {
      const kept = streakAfterMiss(s.powerUps, id, s.streak[id] ?? 0)
      if (kept.used) powerUp[id] = kept.used
      s.streak[id] = kept.streak
      const penalty = allInPenalty(confidence)
      if (penalty < 0) {
        points[id] = penalty
        out.events.push({ playerId: id, points: penalty, reason: 'all-in', itemId: q.itemId })
      }
    }
    out.log.push({
      itemId: q.itemId,
      playerId: id,
      answer: a ? a.choice : null,
      correct: ok,
      elapsedMs: a ? a.elapsedMs : null,
      points: points[id] ?? 0,
      at: a ? a.at : now,
      ...(s.allIn ? { confidence } : {}),
    })
  }
  s.result = {
    correctIndex: q.correctIndex,
    counts,
    points,
    correct,
    allWrong: !anyCorrect && Object.keys(s.answers).length > 0,
    powerUp,
  }
  return out
}

export function revealMs(s: PopQuizState): number {
  return s.result?.allWrong ? REVEAL_ALL_WRONG_MS : REVEAL_MS
}

export function showLeaderboard(s: PopQuizState): boolean {
  return (s.index + 1) % 3 === 0 || s.index === s.questions.length - 1
}

export interface PopQuizView {
  index: number
  total: number
  question: (ReturnType<typeof publicQuestion> & { options: string[] }) | null
  /** Options are shown from the answer phase on. */
  showOptions: boolean
  answered: number
  phoneText: boolean
  /** All-in round (T6.3): the concept of the coming item and how many picked 1×/2×/3×. */
  allIn: { concept: string; counts: [number, number, number] } | null
  reveal: {
    correctIndex: number
    counts: number[]
    explanation: string
    reason?: string
    allWrong: boolean
  } | null
}

export function publicView(
  s: PopQuizState,
  phase: string,
  playerCount: number,
): PopQuizView & {
  players: number
} {
  const q = current(s)
  const revealed = (phase === 'reveal' || phase === 'leaderboard') && s.result !== null
  return {
    index: s.index,
    total: s.questions.length,
    // While players wager they see the concept only, never the question.
    question: q && phase !== 'wager' ? publicQuestion(q) : null,
    showOptions: phase !== 'question' && phase !== 'wager',
    answered: Object.keys(s.answers).length,
    players: playerCount,
    phoneText: s.phoneText,
    allIn: s.allIn
      ? { concept: s.concepts[s.index] ?? '', counts: confidenceCounts(s.confidence) }
      : null,
    reveal:
      revealed && q && s.result
        ? {
            correctIndex: s.result.correctIndex,
            counts: s.result.counts,
            explanation: q.explanation,
            ...(q.reason ? { reason: q.reason } : {}),
            allWrong: s.result.allWrong,
          }
        : null,
  }
}

export interface PopQuizPrivate {
  index: number
  choice: number | null
  /** All-in pick for this item (null when none yet or not an all-in round). */
  confidence: Confidence | null
  /** fifty-fifty: options hidden for this player on the current item. */
  removed: number[]
  powerUp: PowerUpStatus | null
  /** `points` is negative for a lost all-in wager; `powerUp` = what fired on this item. */
  result: { correct: boolean; points: number; powerUp: PowerUpId | null } | null
}

export function privateView(s: PopQuizState, phase: string, playerId: string): PopQuizPrivate {
  const a = s.answers[playerId]
  const revealed = (phase === 'reveal' || phase === 'leaderboard') && s.result !== null
  return {
    index: s.index,
    choice: a ? a.choice : null,
    confidence: s.allIn ? (s.confidence[playerId] ?? null) : null,
    removed: s.removed[playerId] ?? [],
    powerUp: powerUpStatus(s.powerUps, playerId),
    result:
      revealed && s.result
        ? {
            correct: s.result.correct[playerId] === true,
            points: s.result.points[playerId] ?? 0,
            powerUp: s.result.powerUp[playerId] ?? null,
          }
        : null,
  }
}
