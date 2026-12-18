/**
 * High Stakes pot split (T6.7, D69, D76): poker side pots. Pure.
 *
 * The pot is cut into layers at every distinct stake. A layer holds (level − previous level)
 * from each player who staked at least `level`, and goes to the best round score among the
 * players still in who reached it (ties split, the remainder to the earliest in join order).
 * Neighbouring layers with the same eligible players form one side pot. A layer nobody still
 * in reached (only folded bets) goes back to its contributors. So nobody wins more from an
 * opponent than they staked themselves, and points are conserved.
 */

export interface PotEntry {
  id: string
  /** Points this player put in. */
  stake: number
  /** Still in (did not fold, still in the room). */
  in: boolean
}

export interface SidePot {
  amount: number
  /** Players still in who reached this pot. Empty = refunded to its contributors. */
  eligible: string[]
  /** Who got it (the contributors for a refund). */
  winners: string[]
}

export interface Settlement {
  pots: SidePot[]
  /** Points paid out per player (0 entries omitted). Sums to the total stake. */
  payouts: Record<string, number>
}

interface Layer {
  amount: number
  eligible: string[]
  contributors: string[]
}

function layers(entries: readonly PotEntry[]): Layer[] {
  const levels = [...new Set(entries.map((e) => e.stake).filter((s) => s > 0))].sort(
    (a, b) => a - b,
  )
  let prev = 0
  return levels.map((level) => {
    const reached = entries.filter((e) => e.stake >= level)
    const each = level - prev
    prev = level
    return {
      amount: each * reached.length,
      eligible: reached.filter((e) => e.in).map((e) => e.id),
      contributors: reached.map((e) => e.id),
    }
  })
}

function sameIds(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id, i) => id === b[i])
}

/** Best round score among `ids` (missing = 0); all tied players, in the given order. */
export function bestScorers(ids: readonly string[], scores: Readonly<Record<string, number>>) {
  const score = (id: string) => scores[id] ?? 0
  const best = Math.max(...ids.map(score))
  return ids.filter((id) => score(id) === best)
}

/** Splits `amount` among `winners`: equal shares, the remainder to the first. */
export function splitAmount(amount: number, winners: readonly string[]): Record<string, number> {
  const out: Record<string, number> = {}
  const share = Math.floor(amount / winners.length)
  for (const id of winners) out[id] = share
  const first = winners[0]
  if (first !== undefined) out[first] = (out[first] ?? 0) + amount - share * winners.length
  return out
}

/**
 * Settles the pot. `entries` must be in join order; stakes are non-negative integers.
 * `scores` = round score change per player.
 */
export function settlePots(
  entries: readonly PotEntry[],
  scores: Readonly<Record<string, number>>,
): Settlement {
  const pots: SidePot[] = []
  for (const layer of layers(entries)) {
    const last = pots.at(-1)
    if (layer.eligible.length === 0) {
      pots.push({ amount: layer.amount, eligible: [], winners: layer.contributors })
    } else if (last && last.eligible.length > 0 && sameIds(last.eligible, layer.eligible)) {
      last.amount += layer.amount
    } else {
      pots.push({
        amount: layer.amount,
        eligible: layer.eligible,
        winners: bestScorers(layer.eligible, scores),
      })
    }
  }
  const payouts: Record<string, number> = {}
  for (const pot of pots) {
    // A refund pays each contributor back exactly; otherwise the winners split it.
    for (const [id, n] of Object.entries(splitAmount(pot.amount, pot.winners)))
      if (n > 0) payouts[id] = (payouts[id] ?? 0) + n
  }
  return { pots, payouts }
}

export type BetOutcome = 'won' | 'even' | 'lost'

/** For the results line: more back than staked, exactly the stake back, or less. */
export function betOutcome(stake: number, payout: number): BetOutcome {
  return payout > stake ? 'won' : payout === stake ? 'even' : 'lost'
}
