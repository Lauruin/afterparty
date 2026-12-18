import { describe, expect, it } from 'vitest'
import { longestIncreasingSubsequence } from './slides.ts'

describe('longestIncreasingSubsequence', () => {
  it('measures almost-right orders fairly', () => {
    expect(longestIncreasingSubsequence([0, 1, 2, 3])).toBe(4)
    expect(longestIncreasingSubsequence([1, 0, 2, 3])).toBe(3)
    expect(longestIncreasingSubsequence([3, 2, 1, 0])).toBe(1)
    expect(longestIncreasingSubsequence([])).toBe(0)
  })
})
