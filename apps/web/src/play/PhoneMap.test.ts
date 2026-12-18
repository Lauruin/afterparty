import { describe, expect, it } from 'vitest'
import { progressMarks } from './PhoneMap.tsx'

describe('progressMarks', () => {
  it('marks finished, next and later rounds', () => {
    expect(progressMarks(4, 2)).toEqual(['done', 'done', 'next', 'todo'])
  })
  it('handles the edges', () => {
    expect(progressMarks(0, 0)).toEqual([])
    expect(progressMarks(2, 0)).toEqual(['next', 'todo'])
    expect(progressMarks(2, 5)).toEqual(['done', 'done'])
  })
})
