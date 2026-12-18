/**
 * Exact SVG geometry for crisp themes (T7.17): the same shapes `sketch()` draws with rough.js,
 * without wobble, multi-stroke or hachure. Pure; numbers rounded to 2 decimals.
 */

export type Pt = readonly [number, number]

export type Shape =
  /** `r` rounds the corners (crisp only; rough.js ignores it). */
  | { kind: 'rect'; x: number; y: number; w: number; h: number; r?: number }
  | { kind: 'ellipse'; cx: number; cy: number; w: number; h: number }
  | { kind: 'line'; x1: number; y1: number; x2: number; y2: number }
  | { kind: 'polygon'; points: [number, number][] }
  | { kind: 'linear'; points: [number, number][] }
  | { kind: 'curve'; points: [number, number][] }
  | { kind: 'path'; d: string }

const n = (v: number): string => String(Math.round(v * 100) / 100)
const pt = (p: Pt): string => `${n(p[0])} ${n(p[1])}`

function polyline(points: readonly Pt[], close: boolean): string {
  if (points.length === 0) return ''
  const [first, ...rest] = points as [Pt, ...Pt[]]
  return `M${pt(first)}${rest.map((p) => ` L${pt(p)}`).join('')}${close ? ' Z' : ''}`
}

/** Smooth curve through all points (Catmull–Rom as cubic Béziers). */
function curveThrough(points: readonly Pt[]): string {
  if (points.length < 3) return polyline(points, false)
  let d = `M${pt(points[0] as Pt)}`
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = (points[i - 1] ?? points[i]) as Pt
    const p1 = points[i] as Pt
    const p2 = points[i + 1] as Pt
    const p3 = (points[i + 2] ?? p2) as Pt
    const c1: Pt = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6]
    const c2: Pt = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]
    d += ` C${pt(c1)} ${pt(c2)} ${pt(p2)}`
  }
  return d
}

function rect(x: number, y: number, w: number, h: number, radius = 0): string {
  const r = Math.max(0, Math.min(radius, w / 2, h / 2))
  if (r === 0) return `M${pt([x, y])} H${n(x + w)} V${n(y + h)} H${n(x)} Z`
  const a = (ex: number, ey: number) => ` A${n(r)} ${n(r)} 0 0 1 ${pt([ex, ey])}`
  return (
    `M${pt([x + r, y])} H${n(x + w - r)}${a(x + w, y + r)} V${n(y + h - r)}` +
    `${a(x + w - r, y + h)} H${n(x + r)}${a(x, y + h - r)} V${n(y + r)}${a(x + r, y)} Z`
  )
}

/** SVG path data of a shape. */
export function crispPath(shape: Shape): string {
  switch (shape.kind) {
    case 'rect':
      return rect(shape.x, shape.y, shape.w, shape.h, shape.r)
    case 'ellipse': {
      const rx = shape.w / 2
      const ry = shape.h / 2
      const arc = (x: number) => ` A${n(rx)} ${n(ry)} 0 1 0 ${pt([x, shape.cy])}`
      return `M${pt([shape.cx - rx, shape.cy])}${arc(shape.cx + rx)}${arc(shape.cx - rx)} Z`
    }
    case 'line':
      return polyline(
        [
          [shape.x1, shape.y1],
          [shape.x2, shape.y2],
        ],
        false,
      )
    case 'polygon':
      return polyline(shape.points, true)
    case 'linear':
      return polyline(shape.points, false)
    case 'curve':
      return curveThrough(shape.points)
    case 'path':
      return shape.d
  }
}

/** Shapes that enclose an area (a fill makes sense). */
export function isClosed(shape: Shape): boolean {
  return (
    shape.kind === 'rect' ||
    shape.kind === 'ellipse' ||
    shape.kind === 'polygon' ||
    shape.kind === 'path'
  )
}
