// Duplicate (slide build step) detection: dHash + text prefix. See PLAN.md T0.3 step 4.

import sharp from 'sharp'

/** 64-bit difference hash: grayscale 9x8, each bit = pixel brighter than its right neighbour. */
export async function dHash(image: Buffer | Uint8Array): Promise<bigint> {
  const { data } = await sharp(image)
    .flatten({ background: '#ffffff' })
    .grayscale()
    .resize(9, 8, { fit: 'fill' })
    .raw()
    .toBuffer({ resolveWithObject: true })
  let hash = 0n
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      hash <<= 1n
      if ((data[y * 9 + x] as number) > (data[y * 9 + x + 1] as number)) hash |= 1n
    }
  }
  return hash
}

export function hamming(a: bigint, b: bigint): number {
  let v = a ^ b
  let n = 0
  while (v) {
    n += Number(v & 1n)
    v >>= 1n
  }
  return n
}

export const DUP_MAX_DISTANCE = 4
/** Looser image distance allowed when the text clearly shows a build step (prefix with real content). */
export const DUP_MAX_DISTANCE_WITH_TEXT = 16
const MIN_PREFIX_CHARS = 10

/** Lines that are only page numbers ("10", "10 / 14", "Page 3", "3 of 12") are ignored in comparisons. */
const PAGE_NUMBER_LINE = /^(page\s*)?\d+(\s*(\/|of)\s*\d+)?$/i

export function comparableText(text: string): string {
  return text
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter((l) => l.length > 0 && !PAGE_NUMBER_LINE.test(l))
    .join(' ')
}

export interface DupInput {
  hash: bigint
  text: string
}

/**
 * Returns dupOf per page (1-based page number or null), array index = page index - 1.
 * Page N is a duplicate of N+1 when the text of N (page-number lines removed) is a prefix of (or equal
 * to) the text of N+1 and the hashes are within DUP_MAX_DISTANCE (DUP_MAX_DISTANCE_WITH_TEXT when the
 * shared text has real content). Chains resolve to the last page of the chain.
 */
export function detectDuplicates(pages: DupInput[]): (number | null)[] {
  const result: (number | null)[] = pages.map(() => null)
  for (let i = 0; i + 1 < pages.length; i++) {
    const a = pages[i] as DupInput
    const b = pages[i + 1] as DupInput
    const ta = comparableText(a.text)
    const tb = comparableText(b.text)
    if (!tb.startsWith(ta)) continue
    const limit = ta.length >= MIN_PREFIX_CHARS ? DUP_MAX_DISTANCE_WITH_TEXT : DUP_MAX_DISTANCE
    if (hamming(a.hash, b.hash) <= limit) {
      result[i] = i + 2
    }
  }
  for (let i = pages.length - 2; i >= 0; i--) {
    const next = result[i]
    if (next !== null && next !== undefined) {
      const further = result[next - 1]
      if (further !== null && further !== undefined) result[i] = further
    }
  }
  return result
}
