import { DEFAULT_PALETTE } from '@afterparty/sprites'
import { describe, expect, it } from 'vitest'
import { hexToRgba, MAX_RECENT, normalizeHex, pushRecent } from './palette.ts'

describe('palette helpers', () => {
  it('converts hex to opaque rgba, falls back to black', () => {
    expect(hexToRgba('#ff8000')).toEqual([255, 128, 0, 255])
    expect(hexToRgba('nope')).toEqual([0, 0, 0, 255])
  })

  it('normalises hex', () => {
    expect(normalizeHex('#FF8000')).toBe('#ff8000')
    expect(normalizeHex('#f80')).toBe('#ff8800')
  })

  it('keeps recent colours newest first without duplicates', () => {
    let r: string[] = []
    r = pushRecent(r, '#123456', DEFAULT_PALETTE)
    r = pushRecent(r, '#654321', DEFAULT_PALETTE)
    r = pushRecent(r, '#123456', DEFAULT_PALETTE)
    expect(r).toEqual(['#123456', '#654321'])
  })

  it('ignores palette colours and caps the list', () => {
    const first = DEFAULT_PALETTE[0] ?? '#000000'
    expect(pushRecent([], first, DEFAULT_PALETTE)).toEqual([])
    let r: string[] = []
    for (let i = 0; i < 20; i++) r = pushRecent(r, `#0000${(i + 16).toString(16)}0`.slice(0, 7), [])
    expect(r.length).toBeLessThanOrEqual(MAX_RECENT)
  })
})
