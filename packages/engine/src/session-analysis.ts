import type { Item } from '@afterparty/pack-schema'
import { toQuestion } from './quiz.ts'
import type { SummaryRound } from './session-summary.ts'
import type { AnswerLogEntry } from './types.ts'

/**
 * Presenter-report analysis (T6.5, D73): misconceptions, fooling lies, concept heatmap and
 * follow-up slides, all computed from the answer log plus a little item/concept metadata.
 */

/** Modes whose logged `answer` is the index into the question's own (unshuffled) options. */
export const CHOICE_ANSWER_MODES: readonly string[] = [
  'pop-quiz',
  'fork-in-the-road',
  'boss-battle',
]

/** What the analysis needs to know about one item. */
export interface ReportItem {
  itemId: string
  conceptIds: string[]
  slideRefs: number[]
  /** Only for choice questions (mcq, true/false, odd one out). */
  choices?: { options: string[]; correctIndex: number }
}

export interface ReportConcept {
  id: string
  name: string
  importance: 1 | 2 | 3
  slides: number[]
}

export interface AnalysisInput {
  rounds: readonly SummaryRound[]
  log: readonly AnswerLogEntry[]
  items: readonly ReportItem[]
  concepts: readonly ReportConcept[]
  slideTitles?: Readonly<Record<number, string>>
}

export interface WrongOption {
  /** Option text; for true/false "true" or "false". */
  text: string
  count: number
  /** count / players who answered the item. */
  share: number
}

export interface MisconceptionItem {
  itemId: string
  roundIndex: number
  answered: number
  wrongShare: number
  wrong: WrongOption[]
}

export type FoolingKind = 'lie' | 'decoy' | 'entry' | 'seed'

export interface FoolingEntry {
  itemId: string
  roundIndex: number
  modeId: string
  text: string
  kind: FoolingKind
  /** Players who fell for it (picked it). */
  fooled: number
  /** fooled / players who picked something on this item. */
  share: number
}

export interface HeatCell {
  roundIndex: number
  judged: number
  correct: number
  /** correct / judged. */
  rate: number
}

export interface HeatRow {
  conceptId: string
  name: string
  importance: 1 | 2 | 3
  /** Only rounds where the concept was asked. */
  cells: HeatCell[]
  judged: number
  correct: number
  rate: number | null
}

export interface FollowUpSlide {
  slide: number
  title: string | null
  /** Weak concepts this slide belongs to. */
  conceptIds: string[]
  /** Lowest correct rate among those concepts. */
  rate: number
}

export interface SessionAnalysis {
  misconceptions: MisconceptionItem[]
  fooling: FoolingEntry[]
  heatmap: { roundIndexes: number[]; rows: HeatRow[] }
  followUps: FollowUpSlide[]
}

export const WEAK_RATE = 0.6
export const MIN_JUDGED_FOR_WEAK = 3
const MAX_MISCONCEPTIONS = 8
const WRONG_PER_ITEM = 3
const MAX_FOOLING = 8
const FOOLING_PER_ITEM = 2
const MAX_FOLLOW_UPS = 6

/** Builds the analysis metadata of one item; `choices` is set for choice questions only. */
export function toReportItem(item: Item): ReportItem {
  const q = toQuestion(item)
  return {
    itemId: item.id,
    conceptIds: item.conceptIds,
    slideRefs: item.slideRefs,
    ...(q ? { choices: { options: q.options, correctIndex: q.correctIndex } } : {}),
  }
}

/** Most chosen wrong options per choice item, items with the largest wrong share first. */
export function misconceptions(input: AnalysisInput): MisconceptionItem[] {
  const out: MisconceptionItem[] = []
  for (const item of input.items) {
    if (!item.choices) continue
    const { options, correctIndex } = item.choices
    const entries = input.log.filter(
      (e) =>
        e.itemId === item.itemId &&
        e.elapsedMs !== null &&
        typeof e.answer === 'number' &&
        CHOICE_ANSWER_MODES.includes(e.modeId),
    )
    if (entries.length === 0) continue
    const counts = new Map<number, number>()
    for (const e of entries) {
      const a = e.answer as number
      if (a === correctIndex || a < 0 || a >= options.length) continue
      counts.set(a, (counts.get(a) ?? 0) + 1)
    }
    const wrong = [...counts]
      .sort((a, b) => b[1] - a[1] || a[0] - b[0])
      .slice(0, WRONG_PER_ITEM)
      .map(([i, count]) => ({
        text: options[i] ?? '',
        count,
        share: count / entries.length,
      }))
    if (wrong.length === 0) continue
    const total = [...counts.values()].reduce((s, n) => s + n, 0)
    out.push({
      itemId: item.itemId,
      roundIndex: entries[0]?.roundIndex ?? 0,
      answered: entries.length,
      wrongShare: total / entries.length,
      wrong,
    })
  }
  return out.sort((a, b) => b.wrongShare - a.wrongShare).slice(0, MAX_MISCONCEPTIONS)
}

interface PickedText {
  text: string
  kind: FoolingKind
}

/** The fooling option a log entry picked, or null (fake-out lie/decoy, confidently-wrong entry/seed). */
function pickedFooling(e: AnswerLogEntry): PickedText | null {
  const a = e.answer
  if (typeof a !== 'object' || a === null) return null
  const r = a as Record<string, unknown>
  if (typeof r.text !== 'string') return null
  if (e.modeId === 'fake-out' && (r.kind === 'lie' || r.kind === 'decoy'))
    return { text: r.text, kind: r.kind }
  if (e.modeId === 'confidently-wrong' && typeof r.entry === 'string')
    return { text: r.text, kind: r.seed === true ? 'seed' : 'entry' }
  return null
}

/** The lies / wrong entries that got the most players to pick them, best first. */
export function foolingEntries(input: AnalysisInput): FoolingEntry[] {
  const picksPerItem = new Map<string, number>()
  const groups = new Map<string, FoolingEntry>()
  for (const e of input.log) {
    if (e.elapsedMs === null || (e.modeId !== 'fake-out' && e.modeId !== 'confidently-wrong'))
      continue
    const key = `${e.roundIndex}\u0000${e.itemId}`
    picksPerItem.set(key, (picksPerItem.get(key) ?? 0) + 1)
    const picked = pickedFooling(e)
    if (!picked) continue
    const gk = `${key}\u0000${picked.text}`
    const g = groups.get(gk)
    if (g) g.fooled += 1
    else
      groups.set(gk, {
        itemId: e.itemId,
        roundIndex: e.roundIndex,
        modeId: e.modeId,
        text: picked.text,
        kind: picked.kind,
        fooled: 1,
        share: 0,
      })
  }
  const perItem = new Map<string, number>()
  return [...groups.values()]
    .map((g) => ({
      ...g,
      share: g.fooled / (picksPerItem.get(`${g.roundIndex}\u0000${g.itemId}`) ?? 1),
    }))
    .sort((a, b) => b.fooled - a.fooled || a.text.localeCompare(b.text))
    .filter((g) => {
      const k = `${g.roundIndex}\u0000${g.itemId}`
      const n = (perItem.get(k) ?? 0) + 1
      perItem.set(k, n)
      return n <= FOOLING_PER_ITEM
    })
    .slice(0, MAX_FOOLING)
}

/** Correct rate per concept and round (judged answers only), concepts in pack order. */
export function conceptHeatmap(input: AnalysisInput): SessionAnalysis['heatmap'] {
  const conceptsOfItem = new Map(input.items.map((i) => [i.itemId, i.conceptIds]))
  const cells = new Map<string, Map<number, { judged: number; correct: number }>>()
  for (const e of input.log) {
    if (e.correct === null) continue
    for (const c of conceptsOfItem.get(e.itemId) ?? []) {
      const byRound = cells.get(c) ?? new Map()
      const cell = byRound.get(e.roundIndex) ?? { judged: 0, correct: 0 }
      cell.judged += 1
      if (e.correct) cell.correct += 1
      byRound.set(e.roundIndex, cell)
      cells.set(c, byRound)
    }
  }
  const rows: HeatRow[] = []
  const rounds = new Set<number>()
  for (const concept of input.concepts) {
    const byRound = cells.get(concept.id)
    if (!byRound) continue
    const roundCells = [...byRound]
      .sort((a, b) => a[0] - b[0])
      .map(([roundIndex, c]) => ({ roundIndex, ...c, rate: c.correct / c.judged }))
    for (const c of roundCells) rounds.add(c.roundIndex)
    const judged = roundCells.reduce((s, c) => s + c.judged, 0)
    const correct = roundCells.reduce((s, c) => s + c.correct, 0)
    rows.push({
      conceptId: concept.id,
      name: concept.name,
      importance: concept.importance,
      cells: roundCells,
      judged,
      correct,
      rate: judged > 0 ? correct / judged : null,
    })
  }
  return { roundIndexes: [...rounds].sort((a, b) => a - b), rows }
}

/** Slides of weak concepts (rate < WEAK_RATE over at least MIN_JUDGED_FOR_WEAK answers), weakest first. */
export function followUpSlides(input: AnalysisInput, rows: readonly HeatRow[]): FollowUpSlide[] {
  const bySlide = new Map<number, FollowUpSlide>()
  const weak = rows.filter(
    (r) => r.rate !== null && r.rate < WEAK_RATE && r.judged >= MIN_JUDGED_FOR_WEAK,
  )
  for (const row of weak) {
    const rate = row.rate as number
    const concept = input.concepts.find((c) => c.id === row.conceptId)
    const slides = new Set(concept?.slides ?? [])
    for (const i of input.items)
      if (i.conceptIds.includes(row.conceptId)) for (const s of i.slideRefs) slides.add(s)
    for (const slide of slides) {
      const cur = bySlide.get(slide)
      if (cur) {
        cur.conceptIds.push(row.conceptId)
        cur.rate = Math.min(cur.rate, rate)
      } else
        bySlide.set(slide, {
          slide,
          title: input.slideTitles?.[slide] ?? null,
          conceptIds: [row.conceptId],
          rate,
        })
    }
  }
  return [...bySlide.values()]
    .sort(
      (a, b) => a.rate - b.rate || b.conceptIds.length - a.conceptIds.length || a.slide - b.slide,
    )
    .slice(0, MAX_FOLLOW_UPS)
}

export function analyzeSession(input: AnalysisInput): SessionAnalysis {
  const heatmap = conceptHeatmap(input)
  return {
    misconceptions: misconceptions(input),
    fooling: foolingEntries(input),
    heatmap,
    followUps: followUpSlides(input, heatmap.rows),
  }
}
