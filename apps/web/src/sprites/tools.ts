import { bresenhamLine, floodFill, type Rgba, setPixel } from '@afterparty/sprites'

/** Drawing tools of the sprite editor. `picker` and `fill` act on a single click. */
export const TOOLS = ['pencil', 'eraser', 'fill', 'picker', 'line', 'rect'] as const
export type Tool = (typeof TOOLS)[number]

/** Tools that run as a pointer stroke (press, move, release). */
export type StrokeTool = 'pencil' | 'eraser' | 'line' | 'rect'

export const isStrokeTool = (tool: Tool): tool is StrokeTool =>
  tool === 'pencil' || tool === 'eraser' || tool === 'line' || tool === 'rect'

export const TRANSPARENT: Rgba = [0, 0, 0, 0]
export const MIN_BRUSH = 1
export const MAX_BRUSH = 3

/** Pure drawing on a square RGBA buffer (`size * size * 4` bytes). Everything works in place. */

function plot(
  data: Uint8ClampedArray,
  size: number,
  x: number,
  y: number,
  c: Rgba,
  mirror: boolean,
) {
  setPixel(data, size, size, x, y, c)
  if (mirror) setPixel(data, size, size, size - 1 - x, y, c)
}

/** A brush square (1 to 3 px) around (x, y). 2 px covers x..x+1 and y..y+1. */
export function stamp(
  data: Uint8ClampedArray,
  size: number,
  x: number,
  y: number,
  c: Rgba,
  brush: number,
  mirror: boolean,
): void {
  const o = Math.floor((brush - 1) / 2)
  for (let dy = 0; dy < brush; dy++) {
    for (let dx = 0; dx < brush; dx++) plot(data, size, x - o + dx, y - o + dy, c, mirror)
  }
}

/** Pixel-perfect line with the brush (pencil, eraser and line tool). */
export function drawLine(
  data: Uint8ClampedArray,
  size: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  c: Rgba,
  brush: number,
  mirror: boolean,
): void {
  for (const [x, y] of bresenhamLine(x0, y0, x1, y1)) stamp(data, size, x, y, c, brush, mirror)
}

/** Rectangle between two corners, outline (with the brush) or filled. */
export function drawRect(
  data: Uint8ClampedArray,
  size: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  c: Rgba,
  brush: number,
  filled: boolean,
  mirror: boolean,
): void {
  const left = Math.min(x0, x1)
  const right = Math.max(x0, x1)
  const top = Math.min(y0, y1)
  const bottom = Math.max(y0, y1)
  if (filled) {
    for (let y = top; y <= bottom; y++) {
      for (let x = left; x <= right; x++) plot(data, size, x, y, c, mirror)
    }
    return
  }
  drawLine(data, size, left, top, right, top, c, brush, mirror)
  drawLine(data, size, left, bottom, right, bottom, c, brush, mirror)
  drawLine(data, size, left, top, left, bottom, c, brush, mirror)
  drawLine(data, size, right, top, right, bottom, c, brush, mirror)
}

/** Bucket fill from (x, y); with mirror the mirrored seed is filled too. Returns changed pixels. */
export function fillAt(
  data: Uint8ClampedArray,
  size: number,
  x: number,
  y: number,
  c: Rgba,
  mirror: boolean,
): number {
  let changed = floodFill(data, size, size, x, y, c)
  if (mirror) changed += floodFill(data, size, size, size - 1 - x, y, c)
  return changed
}

/** `a` over `b`, straight (non-premultiplied) alpha. Used for the onion skin. */
export function compositeOver(
  top: Uint8ClampedArray,
  bottom: Uint8ClampedArray,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(top.length)
  for (let i = 0; i < top.length; i += 4) {
    const ta = (top[i + 3] ?? 0) / 255
    const ba = (bottom[i + 3] ?? 0) / 255
    const oa = ta + ba * (1 - ta)
    if (oa <= 0) continue
    for (let k = 0; k < 3; k++) {
      out[i + k] = Math.round(((top[i + k] ?? 0) * ta + (bottom[i + k] ?? 0) * ba * (1 - ta)) / oa)
    }
    out[i + 3] = Math.round(oa * 255)
  }
  return out
}

/** The same image with alpha scaled by `factor` (0..1). */
export function withAlpha(data: Uint8ClampedArray, factor: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(data)
  for (let i = 3; i < out.length; i += 4) out[i] = Math.round((out[i] ?? 0) * factor)
  return out
}

export function sameBuffer(a: Uint8ClampedArray, b: Uint8ClampedArray): boolean {
  if (a === b) return true
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
  return true
}
