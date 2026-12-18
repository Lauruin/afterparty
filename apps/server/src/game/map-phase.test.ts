import { describe, expect, it } from 'vitest'
import { MAP_BASE_MS, mapDurationMs, mapWalkMs } from './map-phase.ts'

describe('map phase timing', () => {
  it('scales the base length with the time scale', () => {
    expect(mapDurationMs(1)).toBe(MAP_BASE_MS)
    expect(mapDurationMs(0.75)).toBe(3750)
    expect(mapDurationMs(2)).toBe(10000)
  })
  it('uses an explicit base and never goes negative', () => {
    expect(mapDurationMs(1.5, 1000)).toBe(1500)
    expect(mapDurationMs(-1)).toBe(0)
  })
  it('walks about 4 s, at most 80 % of the phase', () => {
    expect(mapWalkMs(5000)).toBe(4000)
    expect(mapWalkMs(10000)).toBe(4000)
    expect(mapWalkMs(3750)).toBe(3000)
    expect(mapWalkMs(0)).toBe(0)
  })
})
