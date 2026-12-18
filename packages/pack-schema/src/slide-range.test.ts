import { describe, expect, it } from 'vitest'
import { formatSlideRange, parseSlideRange } from './slide-range.ts'

describe('parseSlideRange', () => {
  it('parses ranges and single slides', () => {
    expect(parseSlideRange('1-3, 8,10-11', 12)).toEqual([1, 2, 3, 8, 10, 11])
    expect(parseSlideRange(' 5 2 5 ', 12)).toEqual([2, 5])
  })
  it('empty means all slides', () => {
    expect(parseSlideRange('  ', 12)).toEqual([])
  })
  it('rejects bad input', () => {
    expect(parseSlideRange('0-2', 12)).toBeNull()
    expect(parseSlideRange('3-1', 12)).toBeNull()
    expect(parseSlideRange('13', 12)).toBeNull()
    expect(parseSlideRange('a', 12)).toBeNull()
  })
})

describe('formatSlideRange', () => {
  it('compresses runs and round-trips through the parser', () => {
    expect(formatSlideRange([8, 1, 2, 3, 3, 10, 11])).toBe('1-3, 8, 10-11')
    expect(formatSlideRange([])).toBe('')
    expect(formatSlideRange([4])).toBe('4')
    expect(parseSlideRange(formatSlideRange([1, 2, 5, 7, 8, 9]), 12)).toEqual([1, 2, 5, 7, 8, 9])
  })
})
