import type { PackRuntime } from '@afterparty/pack-schema'

/** Slide helpers for slide-based modes (M3). */

export interface SlideInfo {
  index: number
  /** width / height */
  aspect: number
  title: string | null
}

export function slideInfo(pack: PackRuntime, index: number): SlideInfo {
  const page = pack.ingest.pages.find((p) => p.index === index)
  const meta = pack.pack.slides.find((s) => s.index === index)
  return {
    index,
    aspect: page && page.height > 0 ? page.width / page.height : 16 / 9,
    title: meta?.title ?? null,
  }
}

export function blockOf(pack: PackRuntime, slide: number, blockId: string) {
  return pack.ingest.pages.find((p) => p.index === slide)?.blocks.find((b) => b.id === blockId)
}

/** Length of the longest subsequence of `order` that is in increasing order (put-in-order). */
export function longestIncreasingSubsequence(order: readonly number[]): number {
  const tails: number[] = []
  for (const x of order) {
    let lo = 0
    let hi = tails.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if ((tails[mid] as number) < x) lo = mid + 1
      else hi = mid
    }
    tails[lo] = x
  }
  return tails.length
}
