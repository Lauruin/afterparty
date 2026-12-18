import type { PoseName } from './skeleton.ts'

/** Offset and tilt of a drawn whole-character avatar, in the 100×100 figure space. */
export interface BodyMotion {
  dx: number
  dy: number
  /** Degrees, around the feet. */
  rot: number
}

export const NO_MOTION: BodyMotion = { dx: 0, dy: 0, rot: 0 }

const wave = (t: number, period: number) => Math.sin((2 * Math.PI * t) / period)
/** 0..1 hop: one bounce per period. */
const hop = (t: number, period: number) => Math.abs(wave(t / 2, period))

/**
 * Simple stand-in for stick-figure poses (D67): a drawn character cannot change its limbs, so
 * each pose gets a bob, tilt or jump instead. `t` in seconds; `reduced` (prefers-reduced-motion)
 * returns no motion at all.
 */
export function bodyMotion(pose: PoseName | 'walk', t: number, reduced: boolean): BodyMotion {
  if (reduced) return NO_MOTION
  switch (pose) {
    case 'walk':
    case 'walk1':
    case 'walk2':
      return { dx: 0, dy: -4 * hop(t, 0.6), rot: 4 * wave(t, 1.2) }
    case 'cheer':
      return { dx: 0, dy: -12 * hop(t, 0.8), rot: 3 * wave(t, 0.8) }
    case 'fall':
      return { dx: 0, dy: 0, rot: 14 + 3 * wave(t, 1.4) }
    case 'think':
      return { dx: 0, dy: 0, rot: -6 + 3 * wave(t, 2.4) }
    case 'write':
      return { dx: 0, dy: -1.5 * hop(t, 0.35), rot: 2 * wave(t, 0.7) }
    case 'point':
      return { dx: 3 * wave(t, 1.6), dy: 0, rot: 5 * wave(t, 1.6) }
    default:
      return { dx: 0, dy: -2.5 * hop(t, 2), rot: 2 * wave(t, 2.4) }
  }
}

/** SVG `transform` for a motion, rotating around the feet (50, 100). */
export function motionTransform(m: BodyMotion): string {
  const f = (n: number) => Math.round(n * 100) / 100
  return `translate(${f(m.dx)} ${f(m.dy)}) rotate(${f(m.rot)} 50 100)`
}
