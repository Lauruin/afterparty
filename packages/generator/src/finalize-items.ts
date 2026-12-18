import { ITEM_TYPES, type Item, type McqItem } from '@afterparty/pack-schema'
import { IdCounter } from './items.ts'

/** Final ids: `<prefix>-001` upwards per type in batch order (batch-local ids repeat). */
export function renumber(items: readonly Item[]): Item[] {
  const ids = new IdCounter()
  return items.map((it) => ({ ...it, id: ids.take(it.type) }) as Item)
}

/** Moves the correct option of one mcq to `target` by swapping two options. */
function moveCorrect(it: McqItem, target: number): McqItem {
  if (target === it.correctIndex || target >= it.options.length) return it
  const options = [...it.options]
  const a = options[it.correctIndex] as string
  options[it.correctIndex] = options[target] as string
  options[target] = a
  return { ...it, options, correctIndex: target }
}

/**
 * Spreads the correct answer of mcq items evenly over the option positions (guide §4 mcq,
 * validator warning "mcq-position-imbalance"): each item in order gets the least used position
 * it has, ties to the lowest. Deterministic; other items are unchanged.
 */
export function balanceMcq(items: readonly Item[]): Item[] {
  const used = [0, 0, 0, 0]
  return items.map((it) => {
    if (it.type !== 'mcq') return it
    let best = 0
    for (let p = 1; p < it.options.length; p++) {
      if ((used[p] ?? 0) < (used[best] ?? 0)) best = p
    }
    used[best] = (used[best] ?? 0) + 1
    return moveCorrect(it, best)
  })
}

/** Groups items into `items/<type>.json` contents in the fixed type order. */
export function itemsByType(items: readonly Item[]): Map<Item['type'], Item[]> {
  const out = new Map<Item['type'], Item[]>()
  for (const t of ITEM_TYPES) {
    const list = items.filter((i) => i.type === t)
    if (list.length > 0) out.set(t, list)
  }
  return out
}
