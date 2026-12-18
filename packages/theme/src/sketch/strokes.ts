import { getStroke } from 'perfect-freehand'

/**
 * Freehand drawings (sketch-it, drawn avatars): strokes on a square canvas with coordinates as
 * integers 0..1000, sent in small chunks while drawing (D62). Pure helpers, no DOM.
 */

/** Ink, accent and highlight colours a player can draw with (3 colours, game-modes.md). */
export const SKETCH_COLORS = ['#1E1E1E', '#D55E00', '#0072B2'] as const
/** Stroke widths in canvas units (of 1000). */
export const SKETCH_WIDTHS = [10, 22, 40] as const
export const CANVAS_UNITS = 1000
/** Points per chunk message (keeps messages well under the 4 KB socket limit, D28). */
export const MAX_CHUNK_POINTS = 150
/** Total points per drawing (bandwidth and memory cap). */
export const MAX_DRAWING_POINTS = 8000
export const MAX_STROKES = 300

export interface Stroke {
  id: number
  /** Index into SKETCH_COLORS. */
  c: number
  /** Index into SKETCH_WIDTHS. */
  w: number
  /** Flat [x0, y0, x1, y1, …] in 0..1000. */
  p: number[]
}

/** A chunk of one stroke as sent by the drawing phone. */
export interface StrokeChunk {
  id: number
  c: number
  w: number
  p: number[]
}

export type Drawing = Stroke[]

function validPoints(p: unknown): p is number[] {
  return (
    Array.isArray(p) &&
    p.length % 2 === 0 &&
    p.length <= MAX_CHUNK_POINTS * 2 &&
    p.every((v) => Number.isInteger(v) && v >= 0 && v <= CANVAS_UNITS)
  )
}

export function isChunk(x: unknown): x is StrokeChunk {
  if (typeof x !== 'object' || x === null) return false
  const o = x as Record<string, unknown>
  return (
    Number.isInteger(o.id) &&
    (o.id as number) >= 0 &&
    (o.id as number) < 100_000 &&
    Number.isInteger(o.c) &&
    (o.c as number) >= 0 &&
    (o.c as number) < SKETCH_COLORS.length &&
    Number.isInteger(o.w) &&
    (o.w as number) >= 0 &&
    (o.w as number) < SKETCH_WIDTHS.length &&
    validPoints(o.p)
  )
}

export function pointCount(d: Drawing): number {
  return d.reduce((n, s) => n + s.p.length / 2, 0)
}

/** Appends a chunk (new stroke or continuation). Returns false when it was refused (caps). */
export function addChunk(d: Drawing, chunk: StrokeChunk): boolean {
  if (!isChunk(chunk) || chunk.p.length === 0) return false
  if (pointCount(d) + chunk.p.length / 2 > MAX_DRAWING_POINTS) return false
  const last = d[d.length - 1]
  if (last && last.id === chunk.id) {
    last.p.push(...chunk.p)
    return true
  }
  if (d.some((s) => s.id === chunk.id) || d.length >= MAX_STROKES) return false
  d.push({ id: chunk.id, c: chunk.c, w: chunk.w, p: [...chunk.p] })
  return true
}

/** Removes the last stroke. */
export function undoStroke(d: Drawing): void {
  d.pop()
}

/** SVG path of one stroke (perfect-freehand outline), in canvas units. */
export function strokePath(s: Stroke): string {
  const pts: [number, number][] = []
  for (let i = 0; i + 1 < s.p.length; i += 2) pts.push([s.p[i] as number, s.p[i + 1] as number])
  if (pts.length === 0) return ''
  const outline = getStroke(pts, {
    size: SKETCH_WIDTHS[s.w] ?? SKETCH_WIDTHS[0],
    thinning: 0.5,
    smoothing: 0.5,
    streamline: 0.5,
    last: true,
  })
  if (outline.length === 0) return ''
  const [first, ...rest] = outline
  if (!first) return ''
  const fmt = (n: number) => Math.round(n * 10) / 10
  let d = `M${fmt(first[0] ?? 0)},${fmt(first[1] ?? 0)}`
  for (const p of rest) d += `L${fmt(p[0] ?? 0)},${fmt(p[1] ?? 0)}`
  return `${d}Z`
}

/** Standalone SVG document of a drawing (served for drawn avatar faces, T5.5). */
export function drawingSvg(d: Drawing, background: string | null = '#FFFFFF'): string {
  const paths = d
    .map((s) => {
      const path = strokePath(s)
      return path ? `<path d="${path}" fill="${SKETCH_COLORS[s.c] ?? SKETCH_COLORS[0]}"/>` : ''
    })
    .join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${CANVAS_UNITS} ${CANVAS_UNITS}">${background ? `<rect width="${CANVAS_UNITS}" height="${CANVAS_UNITS}" fill="${background}"/>` : ''}${paths}</svg>`
}

/** What a player drew (D63, D67): just the face, or the whole character. */
export type DrawnKind = 'face' | 'body'

export function isDrawnKind(v: unknown): v is DrawnKind {
  return v === 'face' || v === 'body'
}

/** Point caps per kind: a face is smaller than sketch-it drawings, a body needs more room. */
export const MAX_FACE_POINTS = 2500
export const MAX_BODY_POINTS = 4000

export function maxPointsFor(kind: DrawnKind): number {
  return kind === 'body' ? MAX_BODY_POINTS : MAX_FACE_POINTS
}

/** Copy of `d` without the last strokes that do not fit into `max` points. */
export function fitToPoints(d: Drawing, max: number): Drawing {
  const out: Drawing = []
  let n = 0
  for (const s of d) {
    n += s.p.length / 2
    if (n > max) break
    out.push({ ...s, p: [...s.p] })
  }
  return out
}
