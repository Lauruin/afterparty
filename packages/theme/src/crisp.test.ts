import { describe, expect, it } from 'vitest'
import { crispPath, isClosed } from './crisp.ts'
import { sketch } from './rough.ts'
import { THEMES } from './themes/registry.ts'

describe('crisp geometry', () => {
  it('draws exact rectangles, with optional rounded corners clamped to the size', () => {
    expect(crispPath({ kind: 'rect', x: 0, y: 0, w: 10, h: 5 })).toBe('M0 0 H10 V5 H0 Z')
    const r = crispPath({ kind: 'rect', x: 0, y: 0, w: 10, h: 4, r: 99 })
    expect(r.startsWith('M2 0 H8 A2 2 0 0 1 10 2')).toBe(true)
    expect(r.match(/A/g)).toHaveLength(4)
  })
  it('draws ellipses as two arcs, lines and polylines', () => {
    expect(crispPath({ kind: 'ellipse', cx: 10, cy: 10, w: 20, h: 10 })).toBe(
      'M0 10 A10 5 0 1 0 20 10 A10 5 0 1 0 0 10 Z',
    )
    expect(crispPath({ kind: 'line', x1: 1, y1: 2, x2: 3.456, y2: 4 })).toBe('M1 2 L3.46 4')
    expect(
      crispPath({
        kind: 'polygon',
        points: [
          [0, 0],
          [1, 0],
          [0, 1],
        ],
      }),
    ).toBe('M0 0 L1 0 L0 1 Z')
    expect(crispPath({ kind: 'linear', points: [] })).toBe('')
  })
  it('smooths curves through every point and degrades to a line for two points', () => {
    const d = crispPath({
      kind: 'curve',
      points: [
        [0, 0],
        [10, 10],
        [20, 0],
      ],
    })
    expect(d.startsWith('M0 0 C')).toBe(true)
    expect(d.endsWith('20 0')).toBe(true)
    expect(d.match(/C/g)).toHaveLength(2)
    expect(
      crispPath({
        kind: 'curve',
        points: [
          [0, 0],
          [5, 5],
        ],
      }),
    ).toBe('M0 0 L5 5')
  })
  it('knows which shapes can be filled', () => {
    expect(isClosed({ kind: 'line', x1: 0, y1: 0, x2: 1, y2: 1 })).toBe(false)
    expect(isClosed({ kind: 'path', d: 'M0 0' })).toBe(true)
  })
})

describe('sketch() per render style', () => {
  const rect = { kind: 'rect', x: 0, y: 0, w: 40, h: 20 } as const
  it('returns one exact path in crisp themes: tint for hachure, solid stays solid', () => {
    const [tinted, ...rest] = sketch(rect, { fill: '#FF0000', seed: 3 }, THEMES.clean)
    expect(rest).toHaveLength(0)
    expect(tinted).toMatchObject({ d: 'M0 0 H40 V20 H0 Z', fill: '#FF0000' })
    expect(tinted?.fillOpacity).toBe(THEMES.clean.tint)
    expect(tinted?.strokeWidth).toBe(THEMES.clean.stroke.ui)
    const [solid] = sketch(rect, { fill: '#FF0000', fillStyle: 'solid' }, THEMES.clean)
    expect(solid?.fillOpacity).toBeUndefined()
    const [dashed] = sketch(
      { kind: 'line', x1: 0, y1: 0, x2: 9, y2: 0 },
      { fill: '#FF0000', strokeLineDash: [4, 2] },
      THEMES.clean,
    )
    expect(dashed?.fill).toBeUndefined()
    expect(dashed?.dash).toEqual([4, 2])
  })
  it('keeps rough.js output for the hand-drawn theme (stable per seed)', () => {
    const a = sketch(rect, { seed: 5 }, THEMES.scribble)
    const b = sketch(rect, { seed: 5 }, THEMES.scribble)
    expect(a).toEqual(b)
    expect(a.length).toBeGreaterThan(0)
    expect(a[0]?.d).not.toBe('M0 0 H40 V20 H0 Z')
    expect(a[0]?.stroke).toBe('var(--ink)')
  })
})
