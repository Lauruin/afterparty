import { describe, expect, it } from 'vitest'
import { FRAME_PREFIX, MAX_FRAME_CHARS, SPRITE_ANIMATIONS, SPRITE_SIZES } from './constants.ts'
import {
  emptyPack,
  packAnimations,
  type SpritePack,
  spritePackSchema,
  summarizePack,
} from './pack.ts'
import { BLANK_FRAME_PNG } from './png.ts'

const F = `${FRAME_PREFIX}iVBORw0KGgo=`
const valid = (): SpritePack => ({
  version: 1,
  id: 'hero',
  name: 'Hero',
  size: 32,
  fps: 6,
  animations: { idle: [F] },
})

describe('spritePackSchema', () => {
  it('accepts a minimal pack and a full pack', () => {
    expect(spritePackSchema.safeParse(valid()).success).toBe(true)
    const full = {
      ...valid(),
      updatedAt: '2026-01-01T00:00:00.000Z',
      animations: { idle: [F], walk: [F, F], cheer: [F, F, F], fall: [F, F, F, F, F, F] },
    }
    expect(spritePackSchema.safeParse(full).success).toBe(true)
  })

  it('accepts every allowed size', () => {
    for (const size of SPRITE_SIZES) {
      expect(spritePackSchema.safeParse({ ...valid(), size }).success).toBe(true)
    }
  })

  it('rejects other sizes', () => {
    for (const size of [8, 20, 128, '32']) {
      expect(spritePackSchema.safeParse({ ...valid(), size }).success).toBe(false)
    }
  })

  it('rejects a wrong version', () => {
    expect(spritePackSchema.safeParse({ ...valid(), version: 2 }).success).toBe(false)
  })

  it('rejects bad ids', () => {
    for (const id of ['', 'Hero', 'a b', 'a_b', '../x', 'a'.repeat(41)]) {
      expect(spritePackSchema.safeParse({ ...valid(), id }).success).toBe(false)
    }
    expect(spritePackSchema.safeParse({ ...valid(), id: 'a'.repeat(40) }).success).toBe(true)
  })

  it('checks the name length', () => {
    expect(spritePackSchema.safeParse({ ...valid(), name: '' }).success).toBe(false)
    expect(spritePackSchema.safeParse({ ...valid(), name: '   ' }).success).toBe(false)
    expect(spritePackSchema.safeParse({ ...valid(), name: 'x'.repeat(61) }).success).toBe(false)
    expect(spritePackSchema.safeParse({ ...valid(), name: 'x'.repeat(60) }).success).toBe(true)
  })

  it('checks fps range and integer', () => {
    for (const fps of [0, 13, 2.5, -1]) {
      expect(spritePackSchema.safeParse({ ...valid(), fps }).success).toBe(false)
    }
    for (const fps of [1, 12]) {
      expect(spritePackSchema.safeParse({ ...valid(), fps }).success).toBe(true)
    }
  })

  it('requires idle with 1..6 frames', () => {
    expect(spritePackSchema.safeParse({ ...valid(), animations: {} }).success).toBe(false)
    expect(spritePackSchema.safeParse({ ...valid(), animations: { idle: [] } }).success).toBe(false)
    expect(
      spritePackSchema.safeParse({ ...valid(), animations: { idle: Array(7).fill(F) } }).success,
    ).toBe(false)
    expect(spritePackSchema.safeParse({ ...valid(), animations: { walk: [F] } }).success).toBe(
      false,
    )
  })

  it('rejects optional animations that are empty or too long', () => {
    expect(
      spritePackSchema.safeParse({ ...valid(), animations: { idle: [F], walk: [] } }).success,
    ).toBe(false)
    expect(
      spritePackSchema.safeParse({ ...valid(), animations: { idle: [F], cheer: Array(7).fill(F) } })
        .success,
    ).toBe(false)
  })

  it('rejects unknown keys (strict)', () => {
    expect(spritePackSchema.safeParse({ ...valid(), extra: 1 }).success).toBe(false)
    expect(
      spritePackSchema.safeParse({ ...valid(), animations: { idle: [F], jump: [F] } }).success,
    ).toBe(false)
  })

  it('rejects malformed frames', () => {
    const bad = [
      '',
      'iVBORw0KGgo=',
      'data:image/jpeg;base64,AAAA',
      FRAME_PREFIX,
      `${FRAME_PREFIX}not base64!`,
      `${FRAME_PREFIX}abc`,
      `${FRAME_PREFIX}${'A'.repeat(MAX_FRAME_CHARS)}`,
      'javascript:alert(1)',
    ]
    for (const frame of bad) {
      expect(
        spritePackSchema.safeParse({ ...valid(), animations: { idle: [frame] } }).success,
      ).toBe(false)
    }
  })

  it('accepts a frame exactly at the size limit', () => {
    const body = 'A'.repeat(Math.floor((MAX_FRAME_CHARS - FRAME_PREFIX.length) / 4) * 4)
    expect(body.length % 4).toBe(0)
    const r = spritePackSchema.safeParse({
      ...valid(),
      animations: { idle: [FRAME_PREFIX + body] },
    })
    expect(r.success).toBe(true)
  })
})

describe('emptyPack', () => {
  it('builds a schema-valid pack for every size', () => {
    for (const size of SPRITE_SIZES) {
      const pack = emptyPack('new-one', 'New one', size)
      expect(spritePackSchema.safeParse(pack).success).toBe(true)
      expect(pack.animations.idle).toEqual([BLANK_FRAME_PNG(size)])
    }
  })
})

describe('summarizePack', () => {
  it('counts frames over all animations and uses the first idle frame as thumb', () => {
    const pack: SpritePack = {
      ...valid(),
      updatedAt: 'T',
      animations: { idle: [F, F], walk: [F, F, F] },
    }
    const s = summarizePack(pack)
    expect(s).toEqual({
      id: 'hero',
      name: 'Hero',
      size: 32,
      fps: 6,
      updatedAt: 'T',
      frameCount: 5,
      thumb: F,
    })
  })

  it('falls back to the given updatedAt', () => {
    expect(summarizePack(valid(), 'X').updatedAt).toBe('X')
    expect(summarizePack(valid()).updatedAt).toBe('')
  })
})

describe('packAnimations', () => {
  it('lists present animations in canonical order', () => {
    const pack: SpritePack = { ...valid(), animations: { idle: [F], fall: [F] } }
    expect(packAnimations(pack)).toEqual(['idle', 'fall'])
    expect(SPRITE_ANIMATIONS).toContain('cheer')
  })
})
