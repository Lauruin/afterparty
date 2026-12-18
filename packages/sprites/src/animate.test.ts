import { describe, expect, it } from 'vitest'
import { animationForPose, frameAt } from './animate.ts'
import { FRAME_PREFIX } from './constants.ts'
import type { SpritePack } from './pack.ts'

const f = (n: string) => `${FRAME_PREFIX}${n}AAA`
const pack: SpritePack = {
  version: 1,
  id: 'p',
  name: 'P',
  size: 16,
  fps: 4,
  animations: { idle: [f('i0'), f('i1')], walk: [f('w0'), f('w1'), f('w2')] },
}

describe('frameAt', () => {
  it('picks the frame by fps and wraps', () => {
    // 4 fps: 250 ms per frame
    expect(frameAt(pack, 'walk', 0)).toEqual({ anim: 'walk', index: 0, src: f('w0') })
    expect(frameAt(pack, 'walk', 249).index).toBe(0)
    expect(frameAt(pack, 'walk', 250).index).toBe(1)
    expect(frameAt(pack, 'walk', 500).src).toBe(f('w2'))
    expect(frameAt(pack, 'walk', 750).index).toBe(0)
    expect(frameAt(pack, 'walk', 10_000).index).toBe(40 % 3)
  })

  it('falls back to idle when the animation is missing', () => {
    const r = frameAt(pack, 'cheer', 250)
    expect(r).toEqual({ anim: 'idle', index: 1, src: f('i1') })
    expect(frameAt(pack, 'fall', 500).index).toBe(0)
  })

  it('treats an empty animation list as missing', () => {
    const odd = { ...pack, animations: { ...pack.animations, fall: [] } }
    expect(frameAt(odd, 'fall', 0).anim).toBe('idle')
  })

  it('is safe for negative and non-finite times', () => {
    expect(frameAt(pack, 'idle', -500).index).toBe(0)
    expect(frameAt(pack, 'idle', Number.NaN).index).toBe(0)
    expect(frameAt(pack, 'idle', Number.POSITIVE_INFINITY).index).toBe(0)
  })

  it('shows the single frame forever', () => {
    const one: SpritePack = { ...pack, animations: { idle: [f('x')] } }
    for (const t of [0, 1000, 123_456]) expect(frameAt(one, 'idle', t).index).toBe(0)
  })
})

describe('animationForPose', () => {
  it('maps stick poses', () => {
    expect(animationForPose('idle')).toBe('idle')
    expect(animationForPose('walk1')).toBe('walk')
    expect(animationForPose('walk2')).toBe('walk')
    expect(animationForPose('walk')).toBe('walk')
    expect(animationForPose('cheer')).toBe('cheer')
    expect(animationForPose('fall')).toBe('fall')
  })

  it('maps everything else to idle', () => {
    for (const p of ['', 'wave', 'think', 'sit', 'CHEER']) expect(animationForPose(p)).toBe('idle')
  })
})
