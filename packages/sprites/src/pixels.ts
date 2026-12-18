import type { Rgba } from './colors.ts'

/** All ops work on RGBA (4 bytes per pixel, row-major), e.g. canvas `ImageData.data`. */

function inBounds(w: number, h: number, x: number, y: number): boolean {
  return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < w && y < h
}

/** Colour at (x, y), or null when out of bounds. */
export function getPixel(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  x: number,
  y: number,
): Rgba | null {
  if (!inBounds(w, h, x, y)) return null
  const i = (y * w + x) * 4
  return [data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0, data[i + 3] ?? 0]
}

/** Write a colour; returns false (and does nothing) when out of bounds. */
export function setPixel(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  x: number,
  y: number,
  rgba: Rgba,
): boolean {
  if (!inBounds(w, h, x, y)) return false
  const i = (y * w + x) * 4
  data[i] = rgba[0]
  data[i + 1] = rgba[1]
  data[i + 2] = rgba[2]
  data[i + 3] = rgba[3]
  return true
}

/** Integer points of the line from (x0, y0) to (x1, y1), both ends included. */
export function bresenhamLine(x0: number, y0: number, x1: number, y1: number): [number, number][] {
  let x = Math.round(x0)
  let y = Math.round(y0)
  const ex = Math.round(x1)
  const ey = Math.round(y1)
  const dx = Math.abs(ex - x)
  const dy = -Math.abs(ey - y)
  const sx = x < ex ? 1 : -1
  const sy = y < ey ? 1 : -1
  let err = dx + dy
  const points: [number, number][] = []
  for (;;) {
    points.push([x, y])
    if (x === ex && y === ey) break
    const e2 = 2 * err
    if (e2 >= dy) {
      err += dy
      x += sx
    }
    if (e2 <= dx) {
      err += dx
      y += sy
    }
  }
  return points
}

/**
 * 4-neighbour flood fill from (x, y), in place. A pixel joins the region when every channel is
 * within `tolerance` of the seed pixel's colour. Returns the number of changed pixels
 * (0 when out of bounds or when the seed already has the fill colour).
 */
export function floodFill(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  x: number,
  y: number,
  rgba: Rgba,
  tolerance = 0,
): number {
  const seed = getPixel(data, w, h, x, y)
  if (!seed) return 0
  if (seed[0] === rgba[0] && seed[1] === rgba[1] && seed[2] === rgba[2] && seed[3] === rgba[3]) {
    return 0
  }
  const matches = (i: number): boolean =>
    Math.abs((data[i] ?? 0) - seed[0]) <= tolerance &&
    Math.abs((data[i + 1] ?? 0) - seed[1]) <= tolerance &&
    Math.abs((data[i + 2] ?? 0) - seed[2]) <= tolerance &&
    Math.abs((data[i + 3] ?? 0) - seed[3]) <= tolerance
  const seen = new Uint8Array(w * h)
  const stack: number[] = [y * w + x]
  seen[y * w + x] = 1
  let changed = 0
  while (stack.length > 0) {
    const p = stack.pop() as number
    const px = p % w
    const py = (p - px) / w
    const i = p * 4
    if (!matches(i)) continue
    data[i] = rgba[0]
    data[i + 1] = rgba[1]
    data[i + 2] = rgba[2]
    data[i + 3] = rgba[3]
    changed++
    const next: [number, number][] = [
      [px - 1, py],
      [px + 1, py],
      [px, py - 1],
      [px, py + 1],
    ]
    for (const [nx, ny] of next) {
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue
      const q = ny * w + nx
      if (seen[q]) continue
      seen[q] = 1
      stack.push(q)
    }
  }
  return changed
}

/** Flip the image left to right, in place. */
export function mirrorX(data: Uint8ClampedArray, w: number, h: number): void {
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < Math.floor(w / 2); x++) {
      const a = (y * w + x) * 4
      const b = (y * w + (w - 1 - x)) * 4
      for (let c = 0; c < 4; c++) {
        const t = data[a + c] ?? 0
        data[a + c] = data[b + c] ?? 0
        data[b + c] = t
      }
    }
  }
}

/** Move all pixels by (dx, dy), in place. Pixels shifted out are lost, vacated ones become transparent (no wrap). */
export function shiftPixels(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  dx: number,
  dy: number,
): void {
  const sx = Math.trunc(dx)
  const sy = Math.trunc(dy)
  if (sx === 0 && sy === 0) return
  const src = data.slice()
  data.fill(0)
  for (let y = 0; y < h; y++) {
    const ty = y + sy
    if (ty < 0 || ty >= h) continue
    for (let x = 0; x < w; x++) {
      const tx = x + sx
      if (tx < 0 || tx >= w) continue
      const from = (y * w + x) * 4
      const to = (ty * w + tx) * 4
      data[to] = src[from] ?? 0
      data[to + 1] = src[from + 1] ?? 0
      data[to + 2] = src[from + 2] ?? 0
      data[to + 3] = src[from + 3] ?? 0
    }
  }
}

/** Make every pixel transparent, in place. */
export function clearPixels(data: Uint8ClampedArray): void {
  data.fill(0)
}

/** True when no pixel has any alpha. */
export function isBlankPixels(data: Uint8ClampedArray): boolean {
  for (let i = 3; i < data.length; i += 4) if (data[i] !== 0) return false
  return true
}
