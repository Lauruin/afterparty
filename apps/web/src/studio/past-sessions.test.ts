import { describe, expect, it } from 'vitest'
import { formatSessionTime } from './past-sessions.ts'

describe('formatSessionTime', () => {
  it('formats local date and time with zero padding', () => {
    const d = new Date(2026, 0, 5, 9, 7)
    expect(formatSessionTime(d.toISOString())).toBe('2026-01-05 09:07')
  })
  it('returns an empty string for garbage', () => {
    expect(formatSessionTime('nope')).toBe('')
  })
})
