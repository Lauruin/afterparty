import type { Item } from '@afterparty/pack-schema'
import type { DirectedRound, DirectorMode, PlanReason } from './types.ts'

/** Live adaptation, step 7 (architecture §8.7): swap one planned item for a weak concept's item. */

export interface SwapInfo {
  roundIndex: number
  removedId: string
  addedId: string
  conceptId: string
  reason: PlanReason
}

export interface AdaptInput {
  rounds: readonly DirectedRound[]
  /** Rounds up to and including this index are over; only later rounds can change. */
  playedThrough: number
  conceptId: string
  /** Items the session may use (active, restricted to the chosen slides). */
  items: readonly Item[]
  modes: readonly Pick<DirectorMode, 'id' | 'itemTypes'>[]
}

export interface AdaptResult {
  rounds: DirectedRound[]
  swap: SwapInfo | null
}

function byDifficulty(ids: readonly string[], byId: ReadonlyMap<string, Item>): string[] {
  return ids
    .map((id, idx) => ({ id, idx, d: byId.get(id)?.difficulty ?? 2 }))
    .sort((a, b) => a.d - b.d || a.idx - b.idx)
    .map((x) => x.id)
}

/**
 * In the first not-yet-played round that can consume an unused item of `conceptId` (right item
 * type, never used in the session), replaces the planned item closest in difficulty with it. The
 * item count stays, the round keeps its order easy to hard. A round that already asks about the
 * concept is left alone. Returns the rounds unchanged and `swap: null` when nothing fits.
 */
export function adaptRounds(input: AdaptInput): AdaptResult {
  const byId = new Map(input.items.map((i) => [i.id, i]))
  const used = new Set(input.rounds.flatMap((r) => r.itemIds))
  const unused = input.items.filter(
    (i) => i.conceptIds.includes(input.conceptId) && !used.has(i.id),
  )
  for (let ri = input.playedThrough + 1; ri < input.rounds.length; ri++) {
    const round = input.rounds[ri]
    const mode = input.modes.find((m) => m.id === round?.modeId)
    if (!round || !mode) continue
    const planned = round.itemIds.map((id) => byId.get(id))
    if (planned.some((it) => it?.conceptIds.includes(input.conceptId))) continue
    const fitting = unused.filter((i) => mode.itemTypes.includes(i.type))
    if (fitting.length === 0 || round.itemIds.length === 0) continue
    // Gentlest swap: the fitting item and the replaced item are closest in difficulty.
    const target = Math.round(
      planned.reduce((s, it) => s + (it?.difficulty ?? 2), 0) / planned.length,
    )
    const added = [...fitting].sort(
      (a, b) => Math.abs(a.difficulty - target) - Math.abs(b.difficulty - target),
    )[0] as Item
    const removedId = round.itemIds
      .map((id, idx) => ({
        id,
        idx,
        d: Math.abs((byId.get(id)?.difficulty ?? 2) - added.difficulty),
      }))
      .sort((a, b) => a.d - b.d || b.idx - a.idx)[0]?.id as string
    const itemIds = byDifficulty(
      round.itemIds.map((id) => (id === removedId ? added.id : id)),
      byId,
    )
    const rounds = input.rounds.map((r, i) => (i === ri ? { ...r, itemIds } : r))
    return {
      rounds,
      swap: {
        roundIndex: ri,
        removedId,
        addedId: added.id,
        conceptId: input.conceptId,
        reason: { key: 'director.adapt.swap', params: { concept: input.conceptId } },
      },
    }
  }
  return { rounds: [...input.rounds], swap: null }
}
