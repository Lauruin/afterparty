import { describe, expect, it } from 'vitest'
import type { Rgba } from './colors.ts'
import {
  bresenhamLine,
  clearPixels,
  floodFill,
  getPixel,
  isBlankPixels,
  mirrorX,
  setPixel,
  shiftPixels,
} from './pixels.ts'

const RED: Rgba = [255, 0, 0, 255]
const BLUE: Rgba = [0, 0, 255, 255]
const make = (w: number, h: number) => new Uint8ClampedArray(w * h * 4)

describe('getPixel / setPixel', () => {
  it('round-trips inside the bounds', () => {
    const d = make(4, 3)
    expect(setPixel(d, 4, 3, 2, 1, RED)).toBe(true)
    expect(getPixel(d, 4, 3, 2, 1)).toEqual(RED)
    expect(getPixel(d, 4, 3, 1, 1)).toEqual([0, 0, 0, 0])
    expect(d[(1 * 4 + 2) * 4]).toBe(255)
  })

  it('ignores out of bounds and non-integers', () => {
    const d = make(4, 3)
    for (const [x, y] of [
      [-1, 0],
      [0, -1],
      [4, 0],
      [0, 3],
      [1.5, 1],
    ] as const) {
      expect(setPixel(d, 4, 3, x, y, RED)).toBe(false)
      expect(getPixel(d, 4, 3, x, y)).toBeNull()
    }
    expect(isBlankPixels(d)).toBe(true)
  })
})

describe('bresenhamLine', () => {
  it('draws a single point', () => {
    expect(bresenhamLine(2, 3, 2, 3)).toEqual([[2, 3]])
  })

  it('draws horizontal and vertical lines including both ends', () => {
    expect(bresenhamLine(0, 0, 3, 0)).toEqual([
      [0, 0],
      [1, 0],
      [2, 0],
      [3, 0],
    ])
    expect(bresenhamLine(1, 3, 1, 1)).toEqual([
      [1, 3],
      [1, 2],
      [1, 1],
    ])
  })

  it('draws a diagonal', () => {
    expect(bresenhamLine(0, 0, 3, 3)).toEqual([
      [0, 0],
      [1, 1],
      [2, 2],
      [3, 3],
    ])
  })

  it('draws a shallow line without gaps in both directions', () => {
    const pts = bresenhamLine(0, 0, 6, 2)
    expect(pts).toHaveLength(7)
    expect(pts[0]).toEqual([0, 0])
    expect(pts.at(-1)).toEqual([6, 2])
    for (let i = 1; i < pts.length; i++) {
      const [px, py] = pts[i - 1] as [number, number]
      const [x, y] = pts[i] as [number, number]
      expect(Math.abs(x - px)).toBeLessThanOrEqual(1)
      expect(Math.abs(y - py)).toBeLessThanOrEqual(1)
    }
    const back = bresenhamLine(6, 2, 0, 0)
    expect(back[0]).toEqual([6, 2])
    expect(back.at(-1)).toEqual([0, 0])
    expect(back).toHaveLength(7)
  })

  it('handles steep and negative directions', () => {
    const pts = bresenhamLine(5, 5, 4, -2)
    expect(pts).toHaveLength(8)
    expect(pts[0]).toEqual([5, 5])
    expect(pts.at(-1)).toEqual([4, -2])
  })
})

describe('floodFill', () => {
  it('fills the whole empty canvas', () => {
    const d = make(4, 4)
    expect(floodFill(d, 4, 4, 0, 0, RED)).toBe(16)
    expect(getPixel(d, 4, 4, 3, 3)).toEqual(RED)
  })

  it('stops at a wall (4-neighbour, no diagonal leak)', () => {
    const d = make(3, 3)
    // diagonal wall from top-right to bottom-left
    setPixel(d, 3, 3, 2, 0, BLUE)
    setPixel(d, 3, 3, 1, 1, BLUE)
    setPixel(d, 3, 3, 0, 2, BLUE)
    expect(floodFill(d, 3, 3, 0, 0, RED)).toBe(3)
    expect(getPixel(d, 3, 3, 0, 0)).toEqual(RED)
    expect(getPixel(d, 3, 3, 1, 0)).toEqual(RED)
    expect(getPixel(d, 3, 3, 0, 1)).toEqual(RED)
    expect(getPixel(d, 3, 3, 2, 2)).toEqual([0, 0, 0, 0])
    expect(getPixel(d, 3, 3, 1, 1)).toEqual(BLUE)
  })

  it('returns 0 for the same colour, out of bounds', () => {
    const d = make(3, 3)
    expect(floodFill(d, 3, 3, 1, 1, [0, 0, 0, 0])).toBe(0)
    expect(floodFill(d, 3, 3, -1, 0, RED)).toBe(0)
    expect(floodFill(d, 3, 3, 3, 0, RED)).toBe(0)
    expect(floodFill(d, 3, 3, 0, 3, RED)).toBe(0)
    expect(isBlankPixels(d)).toBe(true)
  })

  it('fills only the matching colour region', () => {
    const d = make(3, 1)
    setPixel(d, 3, 1, 0, 0, RED)
    setPixel(d, 3, 1, 1, 0, BLUE)
    setPixel(d, 3, 1, 2, 0, RED)
    expect(floodFill(d, 3, 1, 0, 0, [0, 255, 0, 255])).toBe(1)
    expect(getPixel(d, 3, 1, 2, 0)).toEqual(RED)
  })

  it('uses tolerance relative to the seed colour', () => {
    const d = make(4, 1)
    setPixel(d, 4, 1, 0, 0, [100, 100, 100, 255])
    setPixel(d, 4, 1, 1, 0, [105, 100, 100, 255])
    setPixel(d, 4, 1, 2, 0, [120, 100, 100, 255])
    setPixel(d, 4, 1, 3, 0, [100, 100, 100, 255])
    const exact = d.slice()
    expect(floodFill(exact, 4, 1, 0, 0, RED, 0)).toBe(1)
    expect(floodFill(d, 4, 1, 0, 0, RED, 5)).toBe(2)
    expect(getPixel(d, 4, 1, 2, 0)).toEqual([120, 100, 100, 255])
    const wide = d.slice()
    setPixel(wide, 4, 1, 0, 0, [100, 100, 100, 255])
    setPixel(wide, 4, 1, 1, 0, [105, 100, 100, 255])
    expect(floodFill(wide, 4, 1, 0, 0, BLUE, 30)).toBe(4)
  })

  it('does not loop when the fill colour lies within tolerance of the seed', () => {
    const d = make(3, 3)
    expect(floodFill(d, 3, 3, 0, 0, [1, 1, 1, 1], 10)).toBe(9)
  })

  it('works on non-square canvases', () => {
    const d = make(5, 2)
    expect(floodFill(d, 5, 2, 4, 1, RED)).toBe(10)
  })
})

describe('mirrorX', () => {
  it('flips left to right (odd and even widths)', () => {
    const odd = make(3, 2)
    setPixel(odd, 3, 2, 0, 0, RED)
    setPixel(odd, 3, 2, 1, 1, BLUE)
    mirrorX(odd, 3, 2)
    expect(getPixel(odd, 3, 2, 2, 0)).toEqual(RED)
    expect(getPixel(odd, 3, 2, 0, 0)).toEqual([0, 0, 0, 0])
    expect(getPixel(odd, 3, 2, 1, 1)).toEqual(BLUE)

    const even = make(4, 1)
    setPixel(even, 4, 1, 0, 0, RED)
    mirrorX(even, 4, 1)
    expect(getPixel(even, 4, 1, 3, 0)).toEqual(RED)
    expect(getPixel(even, 4, 1, 0, 0)).toEqual([0, 0, 0, 0])
  })

  it('is its own inverse', () => {
    const d = make(5, 5)
    setPixel(d, 5, 5, 1, 2, RED)
    setPixel(d, 5, 5, 4, 0, BLUE)
    const copy = d.slice()
    mirrorX(d, 5, 5)
    mirrorX(d, 5, 5)
    expect(d).toEqual(copy)
  })
})

describe('shiftPixels', () => {
  it('moves pixels without wrapping', () => {
    const d = make(3, 3)
    setPixel(d, 3, 3, 0, 0, RED)
    setPixel(d, 3, 3, 2, 2, BLUE)
    shiftPixels(d, 3, 3, 1, 1)
    expect(getPixel(d, 3, 3, 1, 1)).toEqual(RED)
    expect(getPixel(d, 3, 3, 0, 0)).toEqual([0, 0, 0, 0])
    // blue fell off the edge, nothing wrapped to (0, 0)
    let blue = 0
    for (let y = 0; y < 3; y++)
      for (let x = 0; x < 3; x++) {
        const p = getPixel(d, 3, 3, x, y)
        if (p && p[2] === 255 && p[0] === 0) blue++
      }
    expect(blue).toBe(0)
  })

  it('shifts negatively', () => {
    const d = make(3, 1)
    setPixel(d, 3, 1, 2, 0, RED)
    shiftPixels(d, 3, 1, -2, 0)
    expect(getPixel(d, 3, 1, 0, 0)).toEqual(RED)
    shiftPixels(d, 3, 1, -1, 0)
    expect(isBlankPixels(d)).toBe(true)
  })

  it('does nothing for a zero shift and clears for a shift beyond the canvas', () => {
    const d = make(3, 3)
    setPixel(d, 3, 3, 1, 1, RED)
    const copy = d.slice()
    shiftPixels(d, 3, 3, 0, 0)
    expect(d).toEqual(copy)
    shiftPixels(d, 3, 3, 5, 0)
    expect(isBlankPixels(d)).toBe(true)
  })
})

describe('clearPixels / isBlankPixels', () => {
  it('detects and clears content', () => {
    const d = make(2, 2)
    expect(isBlankPixels(d)).toBe(true)
    setPixel(d, 2, 2, 1, 1, [0, 0, 0, 1])
    expect(isBlankPixels(d)).toBe(false)
    clearPixels(d)
    expect(isBlankPixels(d)).toBe(true)
  })

  it('treats invisible colour data (alpha 0) as blank', () => {
    const d = make(1, 1)
    d[0] = 200
    expect(isBlankPixels(d)).toBe(true)
  })
})
