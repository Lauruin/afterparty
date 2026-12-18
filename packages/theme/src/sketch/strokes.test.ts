import { describe, expect, it } from 'vitest'
import {
  addChunk,
  type Drawing,
  isChunk,
  MAX_CHUNK_POINTS,
  MAX_DRAWING_POINTS,
  pointCount,
  strokePath,
  undoStroke,
} from './strokes.ts'

describe('sketch strokes', () => {
  it('validates chunks', () => {
    expect(isChunk({ id: 1, c: 0, w: 1, p: [0, 0, 1000, 1000] })).toBe(true)
    expect(isChunk({ id: 1, c: 5, w: 1, p: [0, 0] })).toBe(false)
    expect(isChunk({ id: 1, c: 0, w: 1, p: [0, 1001] })).toBe(false)
    expect(isChunk({ id: 1, c: 0, w: 1, p: [0] })).toBe(false)
    expect(isChunk({ id: 1, c: 0, w: 1, p: Array(MAX_CHUNK_POINTS * 2 + 2).fill(1) })).toBe(false)
    expect(isChunk('x')).toBe(false)
  })

  it('appends continuation chunks, starts new strokes, undoes', () => {
    const d: Drawing = []
    expect(addChunk(d, { id: 1, c: 0, w: 0, p: [1, 1, 2, 2] })).toBe(true)
    expect(addChunk(d, { id: 1, c: 0, w: 0, p: [3, 3] })).toBe(true)
    expect(addChunk(d, { id: 2, c: 1, w: 2, p: [5, 5] })).toBe(true)
    expect(addChunk(d, { id: 1, c: 0, w: 0, p: [9, 9] })).toBe(false) // old stroke id
    expect(d.map((s) => s.p.length)).toEqual([6, 2])
    expect(pointCount(d)).toBe(4)
    undoStroke(d)
    expect(d).toHaveLength(1)
  })

  it('caps the total points', () => {
    const d: Drawing = []
    let id = 0
    while (addChunk(d, { id: id++, c: 0, w: 0, p: Array(MAX_CHUNK_POINTS * 2).fill(5) })) {}
    expect(pointCount(d)).toBeLessThanOrEqual(MAX_DRAWING_POINTS)
  })

  it('renders an SVG path', () => {
    expect(strokePath({ id: 1, c: 0, w: 1, p: [100, 100, 200, 150, 300, 300] })).toMatch(/^M.*Z$/)
    expect(strokePath({ id: 1, c: 0, w: 1, p: [] })).toBe('')
  })
})

describe('drawingSvg', () => {
  it('renders a standalone SVG with one path per stroke', async () => {
    const { drawingSvg } = await import('./strokes.ts')
    const svg = drawingSvg([{ id: 1, c: 1, w: 1, p: [100, 100, 500, 500] }])
    expect(svg).toMatch(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg"/)
    expect(svg.match(/<path /g)).toHaveLength(1)
    expect(svg).toContain('#D55E00')
    expect(svg).toContain('<rect ')
  })
  it('has no background rect when the background is null (whole-character drawings)', async () => {
    const { drawingSvg } = await import('./strokes.ts')
    expect(drawingSvg([{ id: 1, c: 0, w: 1, p: [1, 1, 9, 9] }], null)).not.toContain('<rect')
  })
})

describe('drawn kinds', () => {
  it('validates kinds and picks the point cap', async () => {
    const { isDrawnKind, maxPointsFor, MAX_BODY_POINTS, MAX_FACE_POINTS } = await import(
      './strokes.ts'
    )
    expect(isDrawnKind('face')).toBe(true)
    expect(isDrawnKind('body')).toBe(true)
    expect(isDrawnKind('head')).toBe(false)
    expect(isDrawnKind(undefined)).toBe(false)
    expect(maxPointsFor('face')).toBe(MAX_FACE_POINTS)
    expect(maxPointsFor('body')).toBe(MAX_BODY_POINTS)
    expect(MAX_BODY_POINTS).toBeGreaterThan(MAX_FACE_POINTS)
  })
  it('fitToPoints drops whole trailing strokes that exceed the cap, without aliasing', async () => {
    const { fitToPoints } = await import('./strokes.ts')
    const d = [
      { id: 1, c: 0, w: 1, p: [1, 1, 2, 2, 3, 3] },
      { id: 2, c: 0, w: 1, p: [4, 4, 5, 5] },
    ]
    expect(fitToPoints(d, 10)).toEqual(d)
    expect(fitToPoints(d, 4)).toEqual([d[0]])
    expect(fitToPoints(d, 2)).toEqual([])
    const copy = fitToPoints(d, 10)
    copy[0]?.p.push(9, 9)
    expect(d[0]?.p).toHaveLength(6)
  })
})
