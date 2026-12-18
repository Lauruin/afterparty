import type { Concept, Item } from '@afterparty/pack-schema'
import type { AnswerLogEntry } from './types.ts'

/** Live adaptation (architecture §8.7): which concept the players just got wrong. */

/** A concept is weak below this accuracy. */
export const WEAK_ACCURACY = 0.5
/** Only concepts at least this important trigger a recap. */
export const RECAP_MIN_IMPORTANCE = 2

export interface ConceptAccuracy {
  conceptId: string
  judged: number
  correct: number
  /** correct / judged, 0..1. */
  accuracy: number
}

/**
 * Per-concept accuracy over the answers logged for `roundIndex`. Each judged answer counts for every
 * concept of its item. Opinion and vote answers (`correct: null`) and answers to unknown items
 * never count.
 */
export function conceptAccuracy(
  log: readonly AnswerLogEntry[],
  itemsById: ReadonlyMap<string, Pick<Item, 'conceptIds'>>,
  roundIndex: number,
): ConceptAccuracy[] {
  const tally = new Map<string, { judged: number; correct: number }>()
  for (const e of log) {
    if (e.roundIndex !== roundIndex || e.correct === null) continue
    const item = itemsById.get(e.itemId)
    if (!item) continue
    for (const conceptId of new Set(item.conceptIds)) {
      const t = tally.get(conceptId) ?? { judged: 0, correct: 0 }
      t.judged += 1
      if (e.correct) t.correct += 1
      tally.set(conceptId, t)
    }
  }
  return [...tally].map(([conceptId, t]) => ({ conceptId, ...t, accuracy: t.correct / t.judged }))
}

/**
 * The concept to recap, or null: important (`importance >= 2`), accuracy below 50 %, not recapped
 * before. The weakest wins; ties go to the more important concept, then to the lower id.
 */
export function pickRecapConcept(
  accuracies: readonly ConceptAccuracy[],
  concepts: readonly Pick<Concept, 'id' | 'importance'>[],
  alreadyRecapped: ReadonlySet<string> = new Set(),
): string | null {
  const byId = new Map(concepts.map((c) => [c.id, c]))
  const weak = accuracies
    .filter((a) => {
      const c = byId.get(a.conceptId)
      return (
        c !== undefined &&
        c.importance >= RECAP_MIN_IMPORTANCE &&
        a.accuracy < WEAK_ACCURACY &&
        !alreadyRecapped.has(a.conceptId)
      )
    })
    .sort(
      (a, b) =>
        a.accuracy - b.accuracy ||
        (byId.get(b.conceptId)?.importance ?? 0) - (byId.get(a.conceptId)?.importance ?? 0) ||
        a.conceptId.localeCompare(b.conceptId),
    )
  return weak[0]?.conceptId ?? null
}

/** What the results screen shows for a weak concept (public: the concept summary is no secret). */
export interface RecapView {
  conceptId: string
  name: string
  explanation: string
  /** First slide of the concept (1-based), when it has one. */
  slide?: number
}

export function recapView(concept: Concept): RecapView {
  const slide = concept.slides[0]
  return {
    conceptId: concept.id,
    name: concept.name,
    explanation: concept.summary,
    ...(slide !== undefined ? { slide } : {}),
  }
}
