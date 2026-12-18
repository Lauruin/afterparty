import { describe, expect, it } from 'vitest'
import { blendPose, POSES, parseAvatar, solvePose } from './skeleton.ts'

describe('stick figure skeleton', () => {
  it('stands upright in the 100×100 box', () => {
    const f = solvePose(POSES.idle)
    expect(f.head[1]).toBeLessThan(f.neck[1])
    expect(f.neck[1]).toBeLessThan(f.pelvis[1])
    expect(Math.max(f.footL[1], f.footR[1])).toBeGreaterThan(90)
    expect(Math.max(f.footL[1], f.footR[1])).toBeLessThanOrEqual(100)
    expect(f.head[1] - f.headR).toBeGreaterThanOrEqual(0)
  })
  it('raises the arms when cheering', () => {
    const f = solvePose(POSES.cheer)
    expect(f.handL[1]).toBeLessThan(f.neck[1])
    expect(f.handR[1]).toBeLessThan(f.neck[1])
  })
  it('blends poses', () => {
    const mid = blendPose(POSES.walk1, POSES.walk2, 0.5)
    expect(mid.thighL).toBeCloseTo(-3)
  })
  it('parses avatars defensively', () => {
    expect(parseAvatar('{"color":"#E69F00","accessory":"crown"}')).toEqual({
      color: '#E69F00',
      accessory: 'crown',
    })
    expect(parseAvatar('nope').accessory).toBe('cap')
  })
})
