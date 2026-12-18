import { describe, expect, it } from 'vitest'
import { formatPace, nextPace, paceKeyDirection } from './pace.ts'

describe('host pace helpers (T7.16)', () => {
  it('formats the multiplier per language', () => {
    expect(formatPace(1.25, 'en')).toBe('×1.25')
    expect(formatPace(1.25, 'de')).toBe('×1,25')
    expect(formatPace(1, 'en')).toBe('×1')
    expect(formatPace(0.75, 'en')).toBe('×0.75')
  })

  it('maps + and - keys', () => {
    expect(paceKeyDirection('+')).toBe(1)
    expect(paceKeyDirection('=')).toBe(1)
    expect(paceKeyDirection('-')).toBe(-1)
    expect(paceKeyDirection('n')).toBeNull()
  })

  it('steps and stops at the ends', () => {
    expect(nextPace(1, 1)).toBe(1.25)
    expect(nextPace(1.5, -1)).toBe(1.25)
    expect(nextPace(2, 1)).toBeNull()
    expect(nextPace(0.75, -1)).toBeNull()
  })
})
