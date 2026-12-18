import { describe, expect, it } from 'vitest'
import {
  clusterOffsets,
  easeInOut,
  figureCap,
  layoutNodes,
  MAX_MAP_FIGURES,
  nodesPerRow,
  pointAlong,
  walkProgress,
} from './map-layout.ts'

describe('nodesPerRow', () => {
  it('uses one, two or three rows', () => {
    expect(nodesPerRow(1)).toBe(1)
    expect(nodesPerRow(6)).toBe(6)
    expect(nodesPerRow(7)).toBe(4)
    expect(nodesPerRow(12)).toBe(6)
    expect(nodesPerRow(13)).toBe(5)
    expect(nodesPerRow(0)).toBe(1)
  })
})

describe('layoutNodes', () => {
  it('returns one point per node, inside the box', () => {
    for (const n of [1, 2, 5, 8, 12, 15]) {
      const pts = layoutNodes(n, 1800, 800)
      expect(pts).toHaveLength(n)
      for (const p of pts) {
        expect(p.x).toBeGreaterThanOrEqual(0)
        expect(p.x).toBeLessThanOrEqual(1800)
        expect(p.y).toBeGreaterThanOrEqual(0)
        expect(p.y).toBeLessThanOrEqual(800)
      }
    }
  })
  it('is empty for no rounds and centres a single node', () => {
    expect(layoutNodes(0, 100, 100)).toEqual([])
    expect(layoutNodes(1, 1000, 600)[0]?.x).toBe(500)
  })
  it('snakes: the second row runs right to left', () => {
    const pts = layoutNodes(8, 1800, 800) // 4 per row
    expect(pts[3]?.x).toBe(pts[4]?.x) // path turns at the same side
    expect((pts[4]?.x ?? 0) > (pts[7]?.x ?? 0)).toBe(true)
  })
  it('keeps distinct points and is deterministic', () => {
    const a = layoutNodes(10, 1800, 800)
    expect(new Set(a.map((p) => `${p.x},${p.y}`)).size).toBe(10)
    expect(layoutNodes(10, 1800, 800)).toEqual(a)
  })
})

describe('walk helpers', () => {
  it('eases and clamps', () => {
    expect(easeInOut(-1)).toBe(0)
    expect(easeInOut(2)).toBe(1)
    expect(easeInOut(0.5)).toBe(0.5)
  })
  it('interpolates along a line, clamped', () => {
    expect(pointAlong({ x: 0, y: 0 }, { x: 100, y: 50 }, 0.5)).toEqual({ x: 50, y: 25 })
    expect(pointAlong({ x: 0, y: 0 }, { x: 100, y: 50 }, 3)).toEqual({ x: 100, y: 50 })
    expect(pointAlong({ x: 0, y: 0 }, { x: 100, y: 50 }, -3)).toEqual({ x: 0, y: 0 })
  })
  it('waits for the delay, then walks; no walk time means arrived', () => {
    expect(walkProgress(100, 4000, 400)).toBe(0)
    expect(walkProgress(2400, 4000, 400)).toBe(0.5)
    expect(walkProgress(9000, 4000, 400)).toBe(1)
    expect(walkProgress(0, 0)).toBe(1)
  })
})

describe('figureCap', () => {
  it('caps at 24 and reports the rest', () => {
    expect(figureCap(5)).toEqual({ shown: 5, extra: 0 })
    expect(figureCap(24)).toEqual({ shown: 24, extra: 0 })
    expect(figureCap(30)).toEqual({ shown: MAX_MAP_FIGURES, extra: 6 })
    expect(figureCap(0)).toEqual({ shown: 0, extra: 0 })
    expect(figureCap(-3)).toEqual({ shown: 0, extra: 0 })
  })
})

describe('clusterOffsets', () => {
  it('has one offset per figure, centred and without overlaps', () => {
    for (const n of [1, 2, 7, 24]) {
      const o = clusterOffsets(n, 50)
      expect(o).toHaveLength(n)
      expect(new Set(o.map((p) => `${p.x},${p.y}`)).size).toBe(n)
      const mx = o.reduce((s, p) => s + p.x, 0) / n
      expect(Math.abs(mx)).toBeLessThan(20)
    }
    expect(clusterOffsets(0, 50)).toEqual([])
    expect(clusterOffsets(1, 50)).toEqual([{ x: 0, y: 0 }])
  })
})
