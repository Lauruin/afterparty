import { describe, expect, it } from 'vitest'
import { minVisionDistance, simulate, VISIONS, visionDistance } from './cvd.ts'

describe('colour vision simulation', () => {
  it('leaves colours unchanged for normal vision and keeps greys grey', () => {
    expect(simulate('#FFFFFF', 'normal')).toEqual([1, 1, 1])
    for (const v of VISIONS) {
      const [r, g, b] = simulate('#808080', v)
      expect(Math.abs(r - g)).toBeLessThan(0.02)
      expect(Math.abs(g - b)).toBeLessThan(0.02)
    }
  })
  it('merges red and green for red-green deficiencies but not for normal vision', () => {
    const red = '#D03030'
    const green = '#609030'
    expect(visionDistance(red, green, 'normal')).toBeGreaterThan(40)
    expect(visionDistance(red, green, 'deuteranopia')).toBeLessThan(
      visionDistance(red, green, 'normal') / 2,
    )
    expect(visionDistance(red, green, 'protanopia')).toBeLessThan(
      visionDistance(red, green, 'normal') / 2,
    )
  })
  it('measures identical colours as 0 and black/white as ~100', () => {
    expect(visionDistance('#123456', '#123456')).toBe(0)
    expect(visionDistance('#000000', '#FFFFFF')).toBeCloseTo(100, 0)
  })
  it('finds the closest pair of a palette across all visions', () => {
    expect(minVisionDistance([])).toBe(0)
    expect(minVisionDistance(['#E69F00'])).toBe(0)
    expect(minVisionDistance(['#000000', '#000000', '#FFFFFF'])).toBe(0)
    // Okabe–Ito answer colours: designed for colour-blind readers.
    expect(minVisionDistance(['#E69F00', '#56B4E9', '#009E73', '#CC79A7'])).toBeGreaterThan(15)
  })
  it('rejects non-hex input', () => {
    expect(() => simulate('red', 'normal')).toThrow()
  })
})
