import {
  type AnswerLogEntry,
  type Item,
  publicQuestion,
  type Question,
  type ScoreEvent,
  scoreCorrect,
  toQuestion,
} from '@afterparty/engine'
import type { PackRuntime } from '@afterparty/pack-schema'

/** Boss Battle rules (docs/game-modes.md#boss-battle) as plain functions on a mutable state. */

export const ATTACK_MS = 3000
export const ANSWER_MS = 20_000
export const QTE_MS = 3000
export const RESOLVE_MS = 5000
export const OUTRO_MS = 7000
export const HP_PER_PLAYER_ITEM = 600
export const HEARTS = 3
export const REVIVE_FRACTION = 0.8
export const DOWNED_MULTIPLIER = 0.5
export const VICTORY_BONUS = 500
export const QTE_GREEN = 1.5
export const QTE_YELLOW = 1.25
export const QTE_MISS = 1
/** Multiplier for every correct answer when the timing game is switched off. */
export const QTE_OFF = 1.25
export const QTE_PERIOD_MS = 1200
/** Zones on the 0..1 bar. */
export const GREEN_ZONE: [number, number] = [0.44, 0.56]
export const YELLOW_ZONE: [number, number] = [0.3, 0.7]

export interface Answer {
  choice: number
  elapsedMs: number
  at: number
}

export interface ItemOutcome {
  correctIndex: number
  correct: Record<string, boolean>
  damage: Record<string, number>
  totalDamage: number
  heartsLost: string[]
  revivedAll: boolean
  correctFraction: number
}

export interface BossState {
  questions: Question[]
  index: number
  shownAt: number
  limitMs: number
  answers: Record<string, Answer>
  hearts: Record<string, number>
  streak: Record<string, number>
  /** Base points of correct answers of the current item (before the QTE multiplier). */
  base: Record<string, number>
  qteStartAt: number
  qteTaps: Record<string, number>
  qteEnabled: boolean
  bossHp: number
  bossMaxHp: number
  bossSlide: number | null
  outcome: ItemOutcome | null
  defeated: boolean
  /** Index of the item that defeated the boss (later items are skipped). */
  defeatedAt: number | null
}

/**
 * The "slide monster": the included slide with the most text blocks among the round's concepts
 * (falls back to the items' own slides).
 */
export function pickBossSlide(pack: PackRuntime | null, items: readonly Item[]): number | null {
  const refs = items.flatMap((i) => i.slideRefs)
  if (!pack) return refs[0] ?? null
  const concepts = new Set(items.flatMap((i) => i.conceptIds))
  const candidates = pack.pack.slides
    .filter((s) => s.include && s.conceptIds.some((c) => concepts.has(c)))
    .map((s) => s.index)
  const pool = candidates.length > 0 ? candidates : refs
  let best: number | null = null
  let bestCount = -1
  for (const idx of pool) {
    const page = pack.ingest.pages.find((p) => p.index === idx)
    const n = page?.blocks.length ?? 0
    if (n > bestCount) {
      best = idx
      bestCount = n
    }
  }
  return best
}

export function createState(
  items: readonly Item[],
  players: readonly string[],
  opts: { qteEnabled: boolean; pack: PackRuntime | null },
): BossState {
  const questions = items.map(toQuestion).filter((q): q is Question => q !== null)
  const hp = Math.max(1, players.length) * Math.max(1, questions.length) * HP_PER_PLAYER_ITEM
  const hearts: Record<string, number> = {}
  for (const id of players) hearts[id] = HEARTS
  return {
    questions,
    index: 0,
    shownAt: 0,
    limitMs: 0,
    answers: {},
    hearts,
    streak: {},
    base: {},
    qteStartAt: 0,
    qteTaps: {},
    qteEnabled: opts.qteEnabled,
    bossHp: hp,
    bossMaxHp: hp,
    bossSlide: pickBossSlide(opts.pack, items),
    outcome: null,
    defeated: false,
    defeatedAt: null,
  }
}

export function addPlayer(s: BossState, id: string): void {
  if (s.hearts[id] === undefined) s.hearts[id] = HEARTS
}

/** Items after the defeat are skipped (their phases get duration 0). */
export function isOver(s: BossState): boolean {
  return s.defeated
}

export function startItem(s: BossState, index: number): void {
  s.index = index
  s.answers = {}
  s.base = {}
  s.qteTaps = {}
  s.qteStartAt = 0
  s.outcome = null
  s.shownAt = 0
  s.limitMs = 0
}

export function openAnswers(s: BossState, now: number, limitMs: number): void {
  s.shownAt = now
  s.limitMs = limitMs
}

export function submitAnswer(s: BossState, playerId: string, choice: number, now: number): boolean {
  const q = s.questions[s.index]
  if (!q || s.shownAt === 0 || s.qteStartAt > 0 || s.outcome || s.answers[playerId]) return false
  if (!Number.isInteger(choice) || choice < 0 || choice >= q.options.length) return false
  s.answers[playerId] = {
    choice,
    elapsedMs: Math.min(Math.max(now - s.shownAt, 0), s.limitMs),
    at: now,
  }
  addPlayer(s, playerId)
  return true
}

export function allAnswered(s: BossState, connected: readonly string[]): boolean {
  return connected.length > 0 && connected.every((id) => s.answers[id] !== undefined)
}

/** At the end of the answer phase: base points for correct answers (streak included). */
export function closeAnswers(s: BossState): void {
  const q = s.questions[s.index]
  if (!q) return
  for (const id of Object.keys(s.hearts)) {
    const a = s.answers[id]
    if (a && a.choice === q.correctIndex) {
      const streak = (s.streak[id] ?? 0) + 1
      s.streak[id] = streak
      s.base[id] = scoreCorrect({ elapsedMs: a.elapsedMs, limitMs: s.limitMs, streak })
    } else {
      s.streak[id] = 0
    }
  }
}

export function hasQte(s: BossState): boolean {
  return s.qteEnabled && Object.keys(s.base).length > 0
}

export function startQte(s: BossState, now: number): void {
  s.qteStartAt = now
}

/** Marker position 0..1 (ping-pong) at `t` ms after the QTE started. */
export function markerAt(t: number, periodMs = QTE_PERIOD_MS): number {
  const phase = (((t % (2 * periodMs)) + 2 * periodMs) % (2 * periodMs)) / periodMs
  return phase <= 1 ? phase : 2 - phase
}

export function qteMultiplier(position: number): number {
  if (position >= GREEN_ZONE[0] && position <= GREEN_ZONE[1]) return QTE_GREEN
  if (position >= YELLOW_ZONE[0] && position <= YELLOW_ZONE[1]) return QTE_YELLOW
  return QTE_MISS
}

/** A tap during the QTE; only correct answerers, first tap counts. Returns the multiplier. */
export function tapQte(s: BossState, playerId: string, now: number): number | null {
  if (s.qteStartAt === 0 || s.outcome || s.base[playerId] === undefined) return null
  if (s.qteTaps[playerId] !== undefined) return null
  const mult = qteMultiplier(markerAt(now - s.qteStartAt))
  s.qteTaps[playerId] = mult
  return mult
}

export interface ScoreOutput {
  events: ScoreEvent[]
  log: Omit<AnswerLogEntry, 'roundIndex' | 'modeId'>[]
}

/** Damage, hearts, revive and (maybe) victory for the current item. */
export function resolveItem(s: BossState, now: number): ScoreOutput {
  const q = s.questions[s.index]
  const out: ScoreOutput = { events: [], log: [] }
  if (!q || s.outcome) return out
  const ids = Object.keys(s.hearts)
  const correct: Record<string, boolean> = {}
  const damage: Record<string, number> = {}
  const heartsLost: string[] = []
  let total = 0
  for (const id of ids) {
    const base = s.base[id]
    const downed = (s.hearts[id] ?? 0) <= 0
    const a = s.answers[id]
    if (base !== undefined) {
      correct[id] = true
      const qte = s.qteEnabled ? (s.qteTaps[id] ?? QTE_MISS) : QTE_OFF
      const dmg = Math.round((base * qte * (downed ? DOWNED_MULTIPLIER : 1)) / 10) * 10
      damage[id] = dmg
      total += dmg
      out.events.push({ playerId: id, points: dmg, reason: 'damage', itemId: q.itemId })
    } else {
      correct[id] = false
      if (!downed) {
        s.hearts[id] = (s.hearts[id] ?? HEARTS) - 1
        heartsLost.push(id)
      }
    }
    out.log.push({
      itemId: q.itemId,
      playerId: id,
      answer: a ? a.choice : null,
      correct: correct[id] === true,
      elapsedMs: a ? a.elapsedMs : null,
      points: damage[id] ?? 0,
      at: a ? a.at : now,
    })
  }
  const fraction = ids.length > 0 ? Object.values(correct).filter(Boolean).length / ids.length : 0
  let revivedAll = false
  if (fraction >= REVIVE_FRACTION) {
    for (const id of ids) {
      if ((s.hearts[id] ?? 0) <= 0) {
        s.hearts[id] = 1
        revivedAll = true
      }
    }
  }
  s.bossHp = Math.max(0, s.bossHp - total)
  if (s.bossHp === 0 && !s.defeated) {
    s.defeated = true
    s.defeatedAt = s.index
    for (const id of ids)
      out.events.push({ playerId: id, points: VICTORY_BONUS, reason: 'victory' })
  }
  s.outcome = {
    correctIndex: q.correctIndex,
    correct,
    damage,
    totalDamage: total,
    heartsLost,
    revivedAll,
    correctFraction: fraction,
  }
  return out
}

export interface BossView {
  index: number
  total: number
  question: ReturnType<typeof publicQuestion> | null
  showOptions: boolean
  answered: number
  players: number
  bossHp: number
  bossMaxHp: number
  bossSlide: number | null
  hearts: Record<string, number>
  qteActive: boolean
  outcome: {
    correctIndex: number
    explanation: string
    totalDamage: number
    hits: number[]
    correctCount: number
    heartsLost: number
    revivedAll: boolean
  } | null
  defeated: boolean
}

export function publicView(s: BossState, phase: string, playerCount: number): BossView {
  const q = s.questions[s.index]
  const revealed = (phase === 'resolve' || phase === 'outro') && s.outcome
  return {
    index: s.index,
    total: s.questions.length,
    question: q ? publicQuestion(q) : null,
    showOptions: phase === 'answer' || phase === 'qte' || phase === 'resolve',
    answered: Object.keys(s.answers).length,
    players: playerCount,
    bossHp: s.bossHp,
    bossMaxHp: s.bossMaxHp,
    bossSlide: s.bossSlide,
    hearts: s.hearts,
    qteActive: phase === 'qte',
    outcome:
      revealed && q && s.outcome
        ? {
            correctIndex: s.outcome.correctIndex,
            explanation: q.explanation,
            totalDamage: s.outcome.totalDamage,
            hits: Object.values(s.outcome.damage).sort((a, b) => b - a),
            correctCount: Object.values(s.outcome.correct).filter(Boolean).length,
            heartsLost: s.outcome.heartsLost.length,
            revivedAll: s.outcome.revivedAll,
          }
        : null,
    defeated: s.defeated && (phase === 'resolve' || phase === 'outro' || s.defeatedAt !== s.index),
  }
}

export interface BossPrivate {
  index: number
  choice: number | null
  hearts: number
  qte: {
    startAt: number
    periodMs: number
    green: [number, number]
    yellow: [number, number]
  } | null
  tapped: number | null
  result: { correct: boolean; damage: number; lostHeart: boolean } | null
}

export function privateView(s: BossState, phase: string, playerId: string): BossPrivate {
  const a = s.answers[playerId]
  const revealed = (phase === 'resolve' || phase === 'outro') && s.outcome
  return {
    index: s.index,
    choice: a ? a.choice : null,
    hearts: s.hearts[playerId] ?? HEARTS,
    qte:
      phase === 'qte' && s.base[playerId] !== undefined && s.qteStartAt > 0
        ? { startAt: s.qteStartAt, periodMs: QTE_PERIOD_MS, green: GREEN_ZONE, yellow: YELLOW_ZONE }
        : null,
    tapped: s.qteTaps[playerId] ?? null,
    result:
      revealed && s.outcome
        ? {
            correct: s.outcome.correct[playerId] === true,
            damage: s.outcome.damage[playerId] ?? 0,
            lostHeart: s.outcome.heartsLost.includes(playerId),
          }
        : null,
  }
}
