/**
 * Procedural stick figure (PLAN.md T1.4, art-direction §2). Pure geometry: a pose is a table of
 * joint angles; `solvePose` turns it into points in a 100×100 box (feet at y≈98).
 *
 * Angles are in degrees. Limbs: 0 = pointing straight down, positive = towards screen right.
 * Torso: 0 = upright, positive = leaning right.
 */

import type { Accessory } from './cosmetics.ts'

export { ACCESSORIES, type Accessory } from './cosmetics.ts'

export interface Pose {
  torso: number
  head: number
  upperArmL: number
  foreArmL: number
  upperArmR: number
  foreArmR: number
  thighL: number
  shinL: number
  thighR: number
  shinR: number
  /** Vertical offset of the pelvis (jumps, crouches); positive = down. */
  lift?: number
}

export const POSES = {
  idle: {
    torso: 0,
    head: 0,
    upperArmL: -18,
    foreArmL: -8,
    upperArmR: 18,
    foreArmR: 8,
    thighL: -10,
    shinL: -6,
    thighR: 10,
    shinR: 6,
  },
  walk1: {
    torso: 4,
    head: 2,
    upperArmL: 28,
    foreArmL: 50,
    upperArmR: -26,
    foreArmR: -10,
    thighL: -28,
    shinL: -10,
    thighR: 22,
    shinR: -12,
  },
  walk2: {
    torso: 4,
    head: 2,
    upperArmL: -26,
    foreArmL: -10,
    upperArmR: 28,
    foreArmR: 50,
    thighL: 22,
    shinL: -12,
    thighR: -28,
    shinR: -10,
  },
  cheer: {
    torso: 0,
    head: 0,
    upperArmL: -150,
    foreArmL: -170,
    upperArmR: 150,
    foreArmR: 170,
    thighL: -16,
    shinL: -10,
    thighR: 16,
    shinR: 10,
    lift: -6,
  },
  fall: {
    torso: 60,
    head: 70,
    upperArmL: -120,
    foreArmL: -160,
    upperArmR: 140,
    foreArmR: 100,
    thighL: -60,
    shinL: -20,
    thighR: 30,
    shinR: 80,
    lift: 14,
  },
  think: {
    torso: 0,
    head: -8,
    upperArmL: -18,
    foreArmL: -6,
    upperArmR: 30,
    foreArmR: 160,
    thighL: -8,
    shinL: -4,
    thighR: 8,
    shinR: 4,
  },
  write: {
    torso: 10,
    head: 14,
    upperArmL: -16,
    foreArmL: -6,
    upperArmR: 50,
    foreArmR: 105,
    thighL: -10,
    shinL: -6,
    thighR: 10,
    shinR: 6,
  },
  point: {
    torso: 0,
    head: 6,
    upperArmL: -18,
    foreArmL: -8,
    upperArmR: 90,
    foreArmR: 95,
    thighL: -10,
    shinL: -6,
    thighR: 10,
    shinR: 6,
  },
} as const satisfies Record<string, Pose>

export type PoseName = keyof typeof POSES

export type Point = [number, number]

export interface SolvedFigure {
  head: Point
  headR: number
  neck: Point
  pelvis: Point
  elbowL: Point
  handL: Point
  elbowR: Point
  handR: Point
  kneeL: Point
  footL: Point
  kneeR: Point
  footR: Point
}

const L = { torso: 30, neck: 4, headR: 9, upperArm: 16, foreArm: 15, thigh: 20, shin: 20 }

function rad(deg: number): number {
  return (deg * Math.PI) / 180
}

/** Point at `len` from `from`, angle 0 = down. */
function down(from: Point, deg: number, len: number): Point {
  return [from[0] + Math.sin(rad(deg)) * len, from[1] + Math.cos(rad(deg)) * len]
}

/** Point at `len` from `from`, angle 0 = up. */
function up(from: Point, deg: number, len: number): Point {
  return [from[0] + Math.sin(rad(deg)) * len, from[1] - Math.cos(rad(deg)) * len]
}

export function solvePose(p: Pose): SolvedFigure {
  const pelvis: Point = [50, 58 + (p.lift ?? 0)]
  const neck = up(pelvis, p.torso, L.torso)
  const head = up(neck, p.head, L.neck + L.headR)
  const shoulder: Point = up(pelvis, p.torso, L.torso - 2)
  const elbowL = down(shoulder, p.upperArmL, L.upperArm)
  const handL = down(elbowL, p.foreArmL, L.foreArm)
  const elbowR = down(shoulder, p.upperArmR, L.upperArm)
  const handR = down(elbowR, p.foreArmR, L.foreArm)
  const kneeL = down(pelvis, p.thighL, L.thigh)
  const footL = down(kneeL, p.shinL, L.shin)
  const kneeR = down(pelvis, p.thighR, L.thigh)
  const footR = down(kneeR, p.shinR, L.shin)
  return {
    head,
    headR: L.headR,
    neck,
    pelvis,
    elbowL,
    handL,
    elbowR,
    handR,
    kneeL,
    footL,
    kneeR,
    footR,
  }
}

/** Linear blend of two poses (t = 0 → a, 1 → b). */
export function blendPose(a: Pose, b: Pose, t: number): Pose {
  const k = Math.min(1, Math.max(0, t))
  const out = {} as Record<keyof Pose, number>
  for (const key of Object.keys(a) as (keyof Pose)[]) {
    out[key] = (a[key] ?? 0) + ((b[key] ?? 0) - (a[key] ?? 0)) * k
  }
  return out as Pose
}

export interface Avatar {
  color: string
  accessory: Accessory | string
}

/** Parses `PlayerState.avatar` JSON; falls back to ink + cap. */
export function parseAvatar(json: string | undefined): Avatar {
  try {
    const v = JSON.parse(json ?? '') as Partial<Avatar>
    if (typeof v.color === 'string' && typeof v.accessory === 'string') {
      return { color: v.color, accessory: v.accessory }
    }
  } catch {
    // fall through
  }
  return { color: '#1E1E1E', accessory: 'cap' }
}
