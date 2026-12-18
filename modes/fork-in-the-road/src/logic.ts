import {
  type AnswerLogEntry,
  type Item,
  publicQuestion,
  type Question,
  type ScoreEvent,
  scoreCorrect,
  toQuestion,
} from '@afterparty/engine'

/**
 * Fork in the Road rules (docs/game-modes.md#fork-in-the-road), as plain functions on a mutable
 * state. Each fork is one question; the answer options are the branches.
 */

export const RISK_MS = 6000
export const APPROACH_MS = 3000
export const CHOOSE_MS = 20_000
export const COLLAPSE_MS = 5000
export const REVEAL_MS = 5000
export const FINISH_MS = 6000
export const SHORTCUT_MULTIPLIER = 1.5
export const GHOST_MULTIPLIER = 0.5
export const SURVIVOR_BONUS = 300
export const REVIVE_STREAK = 2

export interface Runner {
  alive: boolean
  /** Checkpoints passed (the shortcut jumps 2). */
  progress: number
  /** Consecutive correct answers while a ghost. */
  ghostStreak: number
  /** Consecutive correct answers (streak bonus). */
  streak: number
}

export interface Fork {
  question: Question
  /** Difficulty-3 question for players who took the shortcut (every 3rd fork, if available). */
  shortcut: Question | null
}

export interface Choice {
  choice: number
  elapsedMs: number
  at: number
  /** Answered the shortcut question. */
  shortcut: boolean
}

export interface ForkOutcome {
  correctIndex: number
  shortcutCorrectIndex: number | null
  /** Answers per branch (normal question only). */
  counts: number[]
  fell: string[]
  revived: string[]
  everyoneGhost: boolean
  points: Record<string, number>
  correct: Record<string, boolean>
}

export interface ForkState {
  forks: Fork[]
  index: number
  shownAt: number
  limitMs: number
  runners: Record<string, Runner>
  /** Who accepted the shortcut at the current fork. */
  shortcutTakers: Record<string, boolean>
  /** Who decided at the risk prompt (yes or no). */
  riskDecided: Record<string, boolean>
  choices: Record<string, Choice>
  outcome: ForkOutcome | null
  finished: boolean
  survivorBonus: Record<string, number>
}

/**
 * Builds the forks from the round's items: every 3rd fork gets the hardest remaining
 * difficulty-3 item as its shortcut question (PLAN.md §12: shortcut items come from the round).
 */
export function buildForks(items: readonly Item[]): Fork[] {
  const questions = items.map(toQuestion).filter((q): q is Question => q !== null)
  const hard = questions.filter((q) => q.difficulty === 3)
  const rest = questions.filter((q) => q.difficulty !== 3)
  const forks: Fork[] = []
  const pool = [...rest]
  const shortcuts = [...hard]
  for (;;) {
    // Hard items are kept for shortcuts; when the normal pool runs out they become forks too.
    const main = pool.shift() ?? shortcuts.shift()
    if (!main) break
    const shortcut = forks.length % 3 === 2 ? (shortcuts.shift() ?? null) : null
    forks.push({ question: main, shortcut })
  }
  return forks
}

export function createState(items: readonly Item[]): ForkState {
  return {
    forks: buildForks(items),
    index: 0,
    shownAt: 0,
    limitMs: 0,
    runners: {},
    shortcutTakers: {},
    riskDecided: {},
    choices: {},
    outcome: null,
    finished: false,
    survivorBonus: {},
  }
}

export function runner(s: ForkState, playerId: string): Runner {
  let r = s.runners[playerId]
  if (!r) {
    r = { alive: true, progress: 0, ghostStreak: 0, streak: 0 }
    s.runners[playerId] = r
  }
  return r
}

export function ensureRunners(s: ForkState, playerIds: readonly string[]): void {
  for (const id of playerIds) runner(s, id)
}

export function currentFork(s: ForkState): Fork | undefined {
  return s.forks[s.index]
}

export function hasRisk(s: ForkState, index: number): boolean {
  return s.forks[index]?.shortcut != null
}

export function startFork(s: ForkState, index: number): void {
  s.index = index
  s.shortcutTakers = {}
  s.riskDecided = {}
  s.choices = {}
  s.outcome = null
  s.shownAt = 0
  s.limitMs = 0
}

/** Risk prompt answer. Only alive players may take the shortcut (ghosts have nothing to gain). */
export function decideRisk(s: ForkState, playerId: string, take: boolean): boolean {
  const fork = currentFork(s)
  if (!fork?.shortcut || s.riskDecided[playerId]) return false
  const r = runner(s, playerId)
  s.riskDecided[playerId] = true
  if (take && r.alive) s.shortcutTakers[playerId] = true
  return true
}

export function allDecided(s: ForkState, connected: readonly string[]): boolean {
  return connected.length > 0 && connected.every((id) => s.riskDecided[id])
}

export function openChoices(s: ForkState, now: number, limitMs: number): void {
  s.shownAt = now
  s.limitMs = limitMs
}

export function questionFor(s: ForkState, playerId: string): Question | undefined {
  const fork = currentFork(s)
  if (!fork) return undefined
  return s.shortcutTakers[playerId] && fork.shortcut ? fork.shortcut : fork.question
}

export function submitChoice(s: ForkState, playerId: string, choice: number, now: number): boolean {
  const q = questionFor(s, playerId)
  if (!q || s.shownAt === 0 || s.outcome || s.choices[playerId]) return false
  if (!Number.isInteger(choice) || choice < 0 || choice >= q.options.length) return false
  s.choices[playerId] = {
    choice,
    elapsedMs: Math.min(Math.max(now - s.shownAt, 0), s.limitMs),
    at: now,
    shortcut: s.shortcutTakers[playerId] === true,
  }
  return true
}

export function allChosen(s: ForkState, connected: readonly string[]): boolean {
  return connected.length > 0 && connected.every((id) => s.choices[id] !== undefined)
}

export interface ScoreOutput {
  events: ScoreEvent[]
  log: Omit<AnswerLogEntry, 'roundIndex' | 'modeId'>[]
}

/** Resolves the fork: wrong branches collapse, ghosts may revive, points are awarded. */
export function resolveFork(
  s: ForkState,
  participants: readonly string[],
  now: number,
): ScoreOutput {
  const fork = currentFork(s)
  const out: ScoreOutput = { events: [], log: [] }
  if (!fork || s.outcome) return out
  ensureRunners(s, participants)
  const counts = fork.question.options.map(() => 0)
  const fell: string[] = []
  const revived: string[] = []
  const points: Record<string, number> = {}
  const correct: Record<string, boolean> = {}
  for (const id of Object.keys(s.runners)) {
    const r = runner(s, id)
    const c = s.choices[id]
    const q = c?.shortcut && fork.shortcut ? fork.shortcut : fork.question
    if (c && !c.shortcut) counts[c.choice] = (counts[c.choice] ?? 0) + 1
    const ok = c !== undefined && c.choice === q.correctIndex
    correct[id] = ok
    const wasAlive = r.alive
    if (ok) {
      r.streak++
      let mult = 1
      if (c.shortcut) mult *= SHORTCUT_MULTIPLIER
      if (!wasAlive) mult *= GHOST_MULTIPLIER
      const p = scoreCorrect({
        elapsedMs: c.elapsedMs,
        limitMs: s.limitMs,
        streak: r.streak,
        multiplier: mult,
      })
      points[id] = p
      out.events.push({
        playerId: id,
        points: p,
        reason: c.shortcut ? 'shortcut' : 'correct',
        itemId: q.itemId,
      })
      if (wasAlive) {
        r.progress += c.shortcut ? 2 : 1
      } else {
        r.ghostStreak++
        if (r.ghostStreak >= REVIVE_STREAK) {
          r.alive = true
          r.ghostStreak = 0
          r.progress += 1
          revived.push(id)
        }
      }
    } else {
      r.streak = 0
      if (wasAlive) {
        r.alive = false
        r.ghostStreak = 0
        fell.push(id)
      } else {
        r.ghostStreak = 0
      }
    }
    if (participants.includes(id) || c) {
      out.log.push({
        itemId: q.itemId,
        playerId: id,
        answer: c ? c.choice : null,
        correct: ok,
        elapsedMs: c ? c.elapsedMs : null,
        points: points[id] ?? 0,
        at: c ? c.at : now,
      })
    }
  }
  const everyoneGhost =
    Object.keys(s.runners).length > 0 && Object.values(s.runners).every((r) => !r.alive)
  if (everyoneGhost) {
    for (const r of Object.values(s.runners)) {
      r.alive = true
      r.ghostStreak = 0
    }
  }
  s.outcome = {
    correctIndex: fork.question.correctIndex,
    shortcutCorrectIndex: fork.shortcut ? fork.shortcut.correctIndex : null,
    counts,
    fell,
    revived,
    everyoneGhost,
    points,
    correct,
  }
  return out
}

/** Survivor bonus for everyone still alive at the end. */
export function finishRun(s: ForkState): ScoreEvent[] {
  if (s.finished) return []
  s.finished = true
  const events: ScoreEvent[] = []
  for (const [id, r] of Object.entries(s.runners)) {
    if (!r.alive) continue
    s.survivorBonus[id] = SURVIVOR_BONUS
    events.push({ playerId: id, points: SURVIVOR_BONUS, reason: 'survivor' })
  }
  return events
}

export interface RunnerView {
  id: string
  alive: boolean
  progress: number
}

export interface ForkView {
  fork: number
  forks: number
  question: ReturnType<typeof publicQuestion> | null
  showOptions: boolean
  riskOffered: boolean
  shortcutCrew: number
  /** Live answers per branch (anonymous; normal question only). */
  branchCounts: number[]
  answered: number
  runners: RunnerView[]
  outcome: {
    correctIndex: number
    explanation: string
    counts: number[]
    fell: number
    revived: number
    everyoneGhost: boolean
    shortcutCorrect: number
    shortcutTotal: number
  } | null
  finished: boolean
  survivors: number
}

export function publicView(s: ForkState, phase: string): ForkView {
  const fork = currentFork(s)
  const revealed = (phase === 'collapse' || phase === 'reveal' || phase === 'finish') && s.outcome
  const counts = fork ? fork.question.options.map(() => 0) : []
  for (const c of Object.values(s.choices))
    if (!c.shortcut) counts[c.choice] = (counts[c.choice] ?? 0) + 1
  const takers = Object.keys(s.shortcutTakers)
  return {
    fork: s.index,
    forks: s.forks.length,
    question: fork ? publicQuestion(fork.question) : null,
    showOptions: phase === 'choose' || phase === 'collapse' || phase === 'reveal',
    riskOffered: fork?.shortcut != null,
    shortcutCrew: takers.length,
    branchCounts: counts,
    answered: Object.keys(s.choices).length,
    runners: Object.entries(s.runners).map(([id, r]) => ({
      id,
      alive: r.alive,
      progress: r.progress,
    })),
    outcome:
      revealed && fork && s.outcome
        ? {
            correctIndex: s.outcome.correctIndex,
            explanation: fork.question.explanation,
            counts: s.outcome.counts,
            fell: s.outcome.fell.length,
            revived: s.outcome.revived.length,
            everyoneGhost: s.outcome.everyoneGhost,
            shortcutCorrect: takers.filter((id) => s.outcome?.correct[id]).length,
            shortcutTotal: takers.length,
          }
        : null,
    finished: s.finished,
    survivors: Object.values(s.runners).filter((r) => r.alive).length,
  }
}

export interface ForkPrivate {
  fork: number
  alive: boolean
  ghostStreak: number
  riskDecided: boolean
  shortcut: boolean
  /** The shortcut question (only for players who took it). */
  shortcutQuestion: ReturnType<typeof publicQuestion> | null
  choice: number | null
  result: {
    correct: boolean
    points: number
    fell: boolean
    revived: boolean
    correctText: string | null
    explanation: string | null
  } | null
  survivorBonus: number
}

export function privateView(s: ForkState, phase: string, playerId: string): ForkPrivate {
  const fork = currentFork(s)
  const r = s.runners[playerId] ?? { alive: true, progress: 0, ghostStreak: 0, streak: 0 }
  const took = s.shortcutTakers[playerId] === true
  const c = s.choices[playerId]
  const revealed = (phase === 'collapse' || phase === 'reveal' || phase === 'finish') && s.outcome
  const q = took && fork?.shortcut ? fork.shortcut : fork?.question
  return {
    fork: s.index,
    alive: r.alive,
    ghostStreak: r.ghostStreak,
    riskDecided: s.riskDecided[playerId] === true,
    shortcut: took,
    shortcutQuestion:
      took && fork?.shortcut && phase !== 'risk' ? publicQuestion(fork.shortcut) : null,
    choice: c ? c.choice : null,
    result:
      revealed && s.outcome && q
        ? {
            correct: s.outcome.correct[playerId] === true,
            points: s.outcome.points[playerId] ?? 0,
            fell: s.outcome.fell.includes(playerId),
            revived: s.outcome.revived.includes(playerId),
            // Shortcut takers do not see their question's answer on the host, so send it here.
            correctText:
              took && q.kind !== 'truefalse' ? (q.options[q.correctIndex] ?? null) : null,
            explanation: took ? q.explanation : null,
          }
        : null,
    survivorBonus: s.survivorBonus[playerId] ?? 0,
  }
}
