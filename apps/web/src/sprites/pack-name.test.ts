import { MAX_NAME_CHARS, spritePackSchema } from '@afterparty/sprites'
import { describe, expect, it } from 'vitest'
import { clampName } from './pack-name.ts'

describe('clampName', () => {
  it('leaves short names alone', () => {
    expect(clampName('Hero copy')).toBe('Hero copy')
  })
  it('cuts a too long name to the schema limit without trailing space', () => {
    const long = clampName(`${'a'.repeat(MAX_NAME_CHARS - 1)} copy`)
    expect(long.length).toBeLessThanOrEqual(MAX_NAME_CHARS)
    expect(long).toBe('a'.repeat(MAX_NAME_CHARS - 1))
    expect(spritePackSchema.shape.name.safeParse(long).success).toBe(true)
  })
})
