import { describe, expect, it } from 'vitest'
import { countOf, parseMapView, parseRecapView, parseShopView } from './phase-views.ts'

const map = { fromIndex: 0, toIndex: 1, modeId: 'pop-quiz', walkMs: 4000 }

describe('countOf', () => {
  it('keeps non-negative integers, else 0', () => {
    expect(countOf(3)).toBe(3)
    expect(countOf(0)).toBe(0)
    for (const v of [-1, 1.5, '3', null, undefined, Number.NaN]) expect(countOf(v)).toBe(0)
  })
})

describe('parseMapView', () => {
  it('reads a valid view', () => expect(parseMapView(map)).toEqual(map))
  it('rejects empty and malformed input', () => {
    expect(parseMapView(null)).toBeNull()
    expect(parseMapView('x')).toBeNull()
    expect(parseMapView([map])).toBeNull()
    expect(parseMapView({ ...map, fromIndex: -1 })).toBeNull()
    expect(parseMapView({ ...map, toIndex: 1.5 })).toBeNull()
    expect(parseMapView({ fromIndex: 0, toIndex: 1 })).toBeNull()
  })
  it('treats a missing or negative walk time as no walk', () => {
    expect(parseMapView({ fromIndex: 0, toIndex: 1, modeId: 'x' })?.walkMs).toBe(0)
    expect(parseMapView({ ...map, walkMs: -5 })?.walkMs).toBe(0)
  })
})

describe('parseShopView', () => {
  it('reads the walk and the ready count', () => {
    expect(parseShopView({ ...map, ready: 2, total: 5 })).toEqual({ ...map, ready: 2, total: 5 })
  })
  it('falls back to 0 for bad counts and never reports more ready than total', () => {
    expect(parseShopView(map)).toMatchObject({ ready: 0, total: 0 })
    expect(parseShopView({ ...map, ready: -1, total: '3' })).toMatchObject({ ready: 0, total: 0 })
    expect(parseShopView({ ...map, ready: 9, total: 3 })).toMatchObject({ ready: 3, total: 3 })
  })
  it('rejects an invalid map part', () => {
    expect(parseShopView(null)).toBeNull()
    expect(parseShopView({ ready: 1, total: 2 })).toBeNull()
  })
})

describe('parseRecapView', () => {
  it('reads a full recap', () => {
    const r = { conceptId: 'c-01', name: 'N', explanation: 'E', slide: 3 }
    expect(parseRecapView(r)).toEqual(r)
  })
  it('drops an invalid slide but keeps the text', () => {
    const r = parseRecapView({ conceptId: 'c-01', name: 'N', explanation: 'E', slide: 0 })
    expect(r).toEqual({ conceptId: 'c-01', name: 'N', explanation: 'E' })
  })
  it('returns null for missing or malformed input', () => {
    expect(parseRecapView(undefined)).toBeNull()
    expect(parseRecapView('x')).toBeNull()
    expect(parseRecapView({ conceptId: 'c-01', name: 'N' })).toBeNull()
  })
})
