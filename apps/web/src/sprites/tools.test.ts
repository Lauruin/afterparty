import { getPixel } from '@afterparty/sprites'
import { describe, expect, it } from 'vitest'
import {
  compositeOver,
  drawLine,
  drawRect,
  fillAt,
  isStrokeTool,
  sameBuffer,
  stamp,
  TRANSPARENT,
  withAlpha,
} from './tools.ts'

const S = 8
const RED = [200, 0, 0, 255] as const
const buf = () => new Uint8ClampedArray(S * S * 4)
const at = (d: Uint8ClampedArray, x: number, y: number) => getPixel(d, S, S, x, y)
const count = (d: Uint8ClampedArray) => {
  let n = 0
  for (let i = 3; i < d.length; i += 4) if ((d[i] ?? 0) > 0) n++
  return n
}

describe('stamp', () => {
  it('paints one pixel, ignores out of bounds', () => {
    const d = buf()
    stamp(d, S, 2, 3, RED, 1, false)
    stamp(d, S, -1, 3, RED, 1, false)
    expect(count(d)).toBe(1)
    expect(at(d, 2, 3)).toEqual([...RED])
  })

  it('brush 2 covers x..x+1 and brush 3 is centred', () => {
    const d2 = buf()
    stamp(d2, S, 3, 3, RED, 2, false)
    expect(count(d2)).toBe(4)
    expect(at(d2, 4, 4)).toEqual([...RED])
    const d3 = buf()
    stamp(d3, S, 3, 3, RED, 3, false)
    expect(count(d3)).toBe(9)
    expect(at(d3, 2, 2)).toEqual([...RED])
  })

  it('mirrors horizontally', () => {
    const d = buf()
    stamp(d, S, 1, 2, RED, 1, true)
    expect(at(d, 6, 2)).toEqual([...RED])
    expect(count(d)).toBe(2)
  })

  it('eraser colour clears pixels', () => {
    const d = buf()
    stamp(d, S, 1, 1, RED, 1, false)
    stamp(d, S, 1, 1, TRANSPARENT, 1, false)
    expect(count(d)).toBe(0)
  })
})

describe('lines and shapes', () => {
  it('draws a gap-free horizontal line', () => {
    const d = buf()
    drawLine(d, S, 0, 2, 7, 2, RED, 1, false)
    expect(count(d)).toBe(8)
  })

  it('outline rectangle has no inside, filled has', () => {
    const o = buf()
    drawRect(o, S, 1, 1, 4, 4, RED, 1, false, false)
    expect(count(o)).toBe(12)
    expect(at(o, 2, 2)?.[3]).toBe(0)
    const f = buf()
    drawRect(f, S, 4, 4, 1, 1, RED, 1, true, false)
    expect(count(f)).toBe(16)
  })
})

describe('fillAt', () => {
  it('fills the connected area, mirror fills the other side too', () => {
    const d = buf()
    for (let y = 0; y < S; y++) stamp(d, S, 3, y, RED, 1, false) // wall left of centre
    for (let y = 0; y < S; y++) stamp(d, S, 4, y, RED, 1, false)
    const changed = fillAt(d, S, 0, 0, [0, 0, 200, 255], true)
    expect(changed).toBe(3 * S * 2)
    expect(at(d, 7, 7)).toEqual([0, 0, 200, 255])
  })
})

describe('compositing helpers', () => {
  it('opaque top wins, transparent top shows bottom', () => {
    const top = new Uint8ClampedArray([255, 0, 0, 255, 0, 0, 0, 0])
    const bottom = new Uint8ClampedArray([0, 255, 0, 255, 0, 255, 0, 255])
    expect([...compositeOver(top, bottom)]).toEqual([255, 0, 0, 255, 0, 255, 0, 255])
  })

  it('withAlpha scales alpha only', () => {
    const d = new Uint8ClampedArray([10, 20, 30, 200])
    expect([...withAlpha(d, 0.5)]).toEqual([10, 20, 30, 100])
    expect([...d]).toEqual([10, 20, 30, 200])
  })

  it('sameBuffer compares content', () => {
    expect(sameBuffer(buf(), buf())).toBe(true)
    const a = buf()
    a[0] = 1
    expect(sameBuffer(a, buf())).toBe(false)
  })

  it('isStrokeTool excludes fill and picker', () => {
    expect(isStrokeTool('pencil')).toBe(true)
    expect(isStrokeTool('fill')).toBe(false)
    expect(isStrokeTool('picker')).toBe(false)
  })
})
