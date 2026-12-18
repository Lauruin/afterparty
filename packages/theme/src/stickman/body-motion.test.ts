import { describe, expect, it } from 'vitest'
import { bodyMotion, motionTransform, NO_MOTION } from './body-motion.ts'
import { POSES, type PoseName } from './skeleton.ts'

const poses = [...(Object.keys(POSES) as PoseName[]), 'walk' as const]

describe('bodyMotion', () => {
  it('is exactly still under prefers-reduced-motion, for every pose and time', () => {
    for (const pose of poses)
      for (const t of [0, 0.37, 5]) {
        expect(bodyMotion(pose, t, true)).toEqual(NO_MOTION)
      }
  })
  it('moves, but stays small and finite, for every pose', () => {
    for (const pose of poses) {
      let moved = false
      for (let i = 0; i < 200; i++) {
        const m = bodyMotion(pose, i / 15, false)
        expect(Number.isFinite(m.dx + m.dy + m.rot)).toBe(true)
        expect(Math.abs(m.dx)).toBeLessThanOrEqual(5)
        expect(m.dy).toBeLessThanOrEqual(0) // hops go up, never below the floor
        expect(m.dy).toBeGreaterThanOrEqual(-15)
        expect(Math.abs(m.rot)).toBeLessThanOrEqual(20)
        if (m.dx !== 0 || m.dy !== 0 || m.rot !== 0) moved = true
      }
      expect(moved).toBe(true)
    }
  })
  it('cheer jumps higher than idle bobs', () => {
    const top = (pose: PoseName) =>
      Math.min(...Array.from({ length: 100 }, (_, i) => bodyMotion(pose, i / 20, false).dy))
    expect(top('cheer')).toBeLessThan(top('idle'))
  })
})

describe('motionTransform', () => {
  it('formats a rotation around the feet', () => {
    expect(motionTransform({ dx: 1.234, dy: -2, rot: 3 })).toBe(
      'translate(1.23 -2) rotate(3 50 100)',
    )
  })
})
