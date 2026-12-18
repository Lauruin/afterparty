/** Seeded RNG (mulberry32), architecture §7.5. Deterministic for a given seed. */
export interface Rng {
  /** Float in [0, 1). */
  next(): number
  /** Integer in [min, max], both inclusive. */
  int(min: number, max: number): number
  /** Random element; throws on an empty array. */
  pick<T>(arr: readonly T[]): T
  /** Fisher-Yates shuffle; returns a new array, the input is untouched. */
  shuffle<T>(arr: readonly T[]): T[]
  /** Independent derived stream. Same (seed, label) always gives the same stream,
   * regardless of how much the parent has been consumed. */
  fork(label: string): Rng
}

/** FNV-1a 32-bit hash of a string. */
function hashString(s: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

export function createRng(seed: number): Rng {
  const initial = seed >>> 0
  let a = initial
  const next = (): number => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const int = (min: number, max: number): number => {
    const lo = Math.ceil(Math.min(min, max))
    const hi = Math.floor(Math.max(min, max))
    return lo + Math.floor(next() * (hi - lo + 1))
  }
  return {
    next,
    int,
    pick<T>(arr: readonly T[]): T {
      if (arr.length === 0) throw new Error('rng.pick: empty array')
      return arr[int(0, arr.length - 1)] as T
    },
    shuffle<T>(arr: readonly T[]): T[] {
      const out = [...arr]
      for (let i = out.length - 1; i > 0; i--) {
        const j = int(0, i)
        const tmp = out[i] as T
        out[i] = out[j] as T
        out[j] = tmp
      }
      return out
    },
    fork(label: string): Rng {
      return createRng((initial ^ hashString(label)) >>> 0)
    },
  }
}
