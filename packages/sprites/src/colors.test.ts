import { describe, expect, it } from 'vitest'
import { DEFAULT_PALETTE, parseHex, toHex } from './colors.ts'

describe('parseHex / toHex', () => {
  it('parses 3, 6 and 8 digit hex', () => {
    expect(parseHex('#fff')).toEqual([255, 255, 255, 255])
    expect(parseHex('1f1d2b')).toEqual([31, 29, 43, 255])
    expect(parseHex('#11223380')).toEqual([17, 34, 51, 128])
    expect(parseHex(' #ABCDEF ')).toEqual([171, 205, 239, 255])
  })

  it('rejects invalid input', () => {
    for (const h of ['', '#', '#12', '#12345', '#1234567', '#gggggg', 'red', '#12 456']) {
      expect(parseHex(h)).toBeNull()
    }
  })

  it('formats and clamps', () => {
    expect(toHex([31, 29, 43, 255])).toBe('#1f1d2b')
    expect(toHex([17, 34, 51, 128])).toBe('#11223380')
    expect(toHex([300, -5, 1.4, 255])).toBe('#ff0001')
  })

  it('round-trips', () => {
    for (const h of ['#000000', '#ffffff', '#12ab34', '#12ab3480']) {
      const rgba = parseHex(h)
      expect(rgba && toHex(rgba)).toBe(h)
    }
  })
})

describe('DEFAULT_PALETTE', () => {
  it('has 16 unique valid opaque colours, none neon', () => {
    expect(DEFAULT_PALETTE).toHaveLength(16)
    expect(new Set(DEFAULT_PALETTE).size).toBe(16)
    for (const hex of DEFAULT_PALETTE) {
      const c = parseHex(hex)
      expect(c).not.toBeNull()
      expect(c?.[3]).toBe(255)
      // muted: no channel saturated to 255 together with another at 0
      const [r = 0, g = 0, b = 0] = c ?? []
      expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThan(200)
    }
  })
})
