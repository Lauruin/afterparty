import { emptyPack, type SpritePack } from '@afterparty/sprites'
import { describe, expect, it } from 'vitest'
import {
  frameImageKey,
  packVersion,
  SPRITE_LAYOUT,
  selectSpriteFrame,
  spriteTextureKey,
} from './sprite-logic.ts'

function pack(extra: Partial<SpritePack['animations']> = {}, updatedAt = 't1'): SpritePack {
  return {
    ...emptyPack('p', 'P', 16),
    updatedAt,
    animations: { idle: ['i0', 'i1', 'i2'], ...extra },
  }
}

describe('selectSpriteFrame', () => {
  it('maps poses to animations', () => {
    const p = pack({ walk: ['w0', 'w1', 'w2'], cheer: ['c0'], fall: ['f0', 'f1'] })
    expect(selectSpriteFrame(p, 'idle').anim).toBe('idle')
    expect(selectSpriteFrame(p, 'cheer').src).toBe('c0')
    expect(selectSpriteFrame(p, 'fall').anim).toBe('fall')
    expect(selectSpriteFrame(p, 'sit').anim).toBe('idle')
  })

  it('walk1/walk2 are fixed frames 0 and 1 (mod length)', () => {
    const p = pack({ walk: ['w0', 'w1', 'w2'] })
    expect(selectSpriteFrame(p, 'walk1', 5)).toMatchObject({ index: 0, src: 'w0', animated: false })
    expect(selectSpriteFrame(p, 'walk2', 5)).toMatchObject({ index: 1, src: 'w1', animated: false })
    const one = pack({ walk: ['w0'] })
    expect(selectSpriteFrame(one, 'walk2').index).toBe(0)
  })

  it('cycles with the tick and wraps', () => {
    const p = pack({ walk: ['w0', 'w1'] })
    expect(selectSpriteFrame(p, 'walk', 0).index).toBe(0)
    expect(selectSpriteFrame(p, 'walk', 1).index).toBe(1)
    expect(selectSpriteFrame(p, 'walk', 5).index).toBe(1)
    expect(selectSpriteFrame(p, 'walk', 5).animated).toBe(true)
  })

  it('stays on frame 0 when cycling is off (reduced motion)', () => {
    expect(selectSpriteFrame(pack(), 'idle', 7, false).index).toBe(0)
  })

  it('falls back to idle when the animation is missing', () => {
    const sel = selectSpriteFrame(pack(), 'walk', 1)
    expect(sel).toMatchObject({ anim: 'idle', index: 1, src: 'i1' })
  })

  it('single-frame animations need no timer', () => {
    const p = { ...pack(), animations: { idle: ['only'] } }
    expect(selectSpriteFrame(p, 'idle', 3)).toMatchObject({ index: 0, animated: false })
  })
})

describe('keys', () => {
  it('include pack id, updatedAt, frame, colour, ghost and size', () => {
    const p = pack({ walk: ['w0', 'w1'] })
    const sel = selectSpriteFrame(p, 'walk', 1)
    expect(spriteTextureKey(p, sel, '#ff0000', false, 96)).toBe('spr:p@t1:walk:1:#ff0000:n:96')
    expect(spriteTextureKey(p, sel, '#ff0000', true, 96)).not.toBe(
      spriteTextureKey(p, sel, '#ff0000', false, 96),
    )
  })

  it('changes when the pack is updated', () => {
    const a = pack({}, 't1')
    const b = pack({}, 't2')
    expect(packVersion(a)).not.toBe(packVersion(b))
    expect(frameImageKey(a, 'idle', 0)).not.toBe(frameImageKey(b, 'idle', 0))
  })

  it('has a fallback version without updatedAt', () => {
    const { updatedAt: _u, ...rest } = pack()
    expect(packVersion(rest)).toBe('p@16-6-3')
  })
})

describe('layout', () => {
  it('keeps the ring inside the box', () => {
    expect(SPRITE_LAYOUT.ringCy + SPRITE_LAYOUT.ringRy).toBeLessThanOrEqual(1)
  })
})
