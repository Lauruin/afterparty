import { describe, expect, it } from 'vitest'
import { canvasPoint, farEnough, ownsStroke, startsStroke } from './input.ts'

const rect = { left: 100, top: 50, width: 500, height: 500 }

describe('canvasPoint', () => {
  it('maps client pixels to canvas units', () => {
    expect(canvasPoint(rect, 350, 300)).toEqual([500, 500])
    expect(canvasPoint(rect, 100, 50)).toEqual([0, 0])
  })
  it('clamps pointers that left the canvas (pointer capture keeps reporting them)', () => {
    expect(canvasPoint(rect, -40, 9999)).toEqual([0, 1000])
    expect(canvasPoint(rect, 9999, -40)).toEqual([1000, 0])
  })
  it('returns null for an unmeasured box', () => {
    expect(canvasPoint({ ...rect, width: 0 }, 1, 1)).toBeNull()
    expect(canvasPoint({ ...rect, height: 0 }, 1, 1)).toBeNull()
  })
})

describe('farEnough', () => {
  it('accepts the first point', () => expect(farEnough(null, [5, 5])).toBe(true))
  it('rejects near-duplicates and accepts real movement', () => {
    expect(farEnough([100, 100], [101, 101])).toBe(false)
    expect(farEnough([100, 100], [100, 100])).toBe(false)
    expect(farEnough([100, 100], [103, 103])).toBe(true)
    expect(farEnough([100, 100], [104, 100])).toBe(true)
  })
  it('honours a custom distance', () => expect(farEnough([0, 0], [3, 0], 3)).toBe(true))
})

describe('startsStroke', () => {
  it('lets the primary pointer with the main button draw (mouse, pen, touch)', () => {
    expect(startsStroke({ button: 0, isPrimary: true })).toBe(true)
  })
  it('ignores right/middle clicks and extra fingers', () => {
    expect(startsStroke({ button: 2, isPrimary: true })).toBe(false)
    expect(startsStroke({ button: 1, isPrimary: true })).toBe(false)
    expect(startsStroke({ button: 0, isPrimary: false })).toBe(false)
  })
})

describe('ownsStroke', () => {
  it('accepts only the pointer that started the stroke', () => {
    expect(ownsStroke({ pointerId: 3 }, 3)).toBe(true)
    expect(ownsStroke({ pointerId: 3 }, 4)).toBe(false) // a second finger
    expect(ownsStroke(null, 3)).toBe(false) // no stroke in progress
  })
})
