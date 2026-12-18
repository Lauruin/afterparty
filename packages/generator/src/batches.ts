import { ITEM_TYPES, type ItemType } from '@afterparty/pack-schema'

/** Splits the slides that generate items into batches of at most `size` consecutive slides. */
export function makeBatches(slides: readonly number[], size: number): number[][] {
  const n = Math.max(1, Math.floor(size))
  const out: number[][] = []
  for (let i = 0; i < slides.length; i += n) out.push(slides.slice(i, i + n))
  return out
}

/**
 * Splits `total` over `weights` in proportion, rounding by largest remainder (ties: earlier
 * index), so the parts always add up to `total`.
 */
export function distribute(total: number, weights: readonly number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0)
  if (sum <= 0 || total <= 0) return weights.map(() => 0)
  const exact = weights.map((w) => (total * w) / sum)
  const out = exact.map(Math.floor)
  let rest = total - out.reduce((a, b) => a + b, 0)
  const order = exact
    .map((x, i) => ({ i, frac: x - Math.floor(x) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i)
  for (const { i } of order) {
    if (rest <= 0) break
    out[i] = (out[i] ?? 0) + 1
    rest--
  }
  return out
}

/** Per-batch item targets: the pack totals split by the number of slides in each batch. */
export function batchTargets(
  totals: Record<ItemType, number>,
  batches: readonly (readonly number[])[],
): Record<ItemType, number>[] {
  const weights = batches.map((b) => b.length)
  const perType = Object.fromEntries(
    ITEM_TYPES.map((t) => [t, distribute(totals[t], weights)]),
  ) as Record<ItemType, number[]>
  return batches.map(
    (_, b) =>
      Object.fromEntries(ITEM_TYPES.map((t) => [t, perType[t][b] ?? 0])) as Record<
        ItemType,
        number
      >,
  )
}
