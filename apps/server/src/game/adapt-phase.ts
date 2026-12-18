import {
  type AdaptResult,
  type AnswerLogEntry,
  adaptRounds,
  conceptAccuracy,
  type DirectedRound,
  type DirectorMode,
  pickRecapConcept,
  type RecapView,
  recapView,
} from '@afterparty/engine'
import type { Concept, Item } from '@afterparty/pack-schema'

/** Live adaptation between rounds (T6.4, D71, architecture §8.7): pure helpers for the runner. */

/** The recap card extends the results screen by this much at timeScale 1. */
export const RECAP_EXTRA_MS = 5000

/** Extra results time for a recap, scaled like the other phases (slower sessions get longer). */
export function recapExtraMs(timeScale: number, baseMs = RECAP_EXTRA_MS): number {
  return Math.max(0, Math.round(baseMs * timeScale))
}

export interface AdaptOutcome {
  recap: RecapView | null
  rounds: DirectedRound[]
  /** Log line for the session events, null when no item was swapped. */
  swapEvent: string | null
}

export interface AdaptContext {
  rounds: readonly DirectedRound[]
  roundIndex: number
  log: readonly AnswerLogEntry[]
  concepts: readonly Concept[]
  /** Items the session may use (active, restricted to the chosen slides). */
  items: readonly Item[]
  modes: readonly DirectorMode[]
  /** Concepts already recapped in this session. */
  recapped: ReadonlySet<string>
}

/**
 * After round `roundIndex`: finds a weak important concept for the recap card and, when a later
 * round can consume a fitting unused item, swaps it in. At most one recap per call.
 */
export function adaptAfterRound(ctx: AdaptContext): AdaptOutcome {
  const unchanged = { recap: null, rounds: [...ctx.rounds], swapEvent: null }
  const itemsById = new Map(ctx.items.map((i) => [i.id, i]))
  const conceptId = pickRecapConcept(
    conceptAccuracy(ctx.log, itemsById, ctx.roundIndex),
    ctx.concepts,
    ctx.recapped,
  )
  const concept = ctx.concepts.find((c) => c.id === conceptId)
  if (!concept) return unchanged
  const { rounds, swap }: AdaptResult = adaptRounds({
    rounds: ctx.rounds,
    playedThrough: ctx.roundIndex,
    conceptId: concept.id,
    items: ctx.items,
    modes: ctx.modes,
  })
  return {
    recap: recapView(concept),
    rounds,
    swapEvent: swap
      ? `adapted: round ${swap.roundIndex + 1} swaps ${swap.removedId} for ${swap.addedId} (weak concept ${concept.id}: ${concept.name})`
      : null,
  }
}
