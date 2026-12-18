import { describe, expect, it } from 'vitest'
import {
  allInPenalty,
  calibration,
  confidenceCounts,
  isConfidence,
  isFinalRound,
} from './all-in.ts'
import type { AnswerLogEntry } from './types.ts'

function entry(p: Partial<AnswerLogEntry>): AnswerLogEntry {
  return {
    roundIndex: 0,
    modeId: 'pop-quiz',
    itemId: 'i',
    playerId: 'a',
    answer: 0,
    correct: true,
    elapsedMs: 1000,
    points: 0,
    at: 0,
    ...p,
  }
}

describe('all-in', () => {
  it('penalty is -(m-1) × 500', () => {
    expect(allInPenalty(1)).toBe(0)
    expect(allInPenalty(2)).toBe(-500)
    expect(allInPenalty(3)).toBe(-1000)
  })
  it('final round = last of at least 2', () => {
    expect(isFinalRound(0, 1)).toBe(false)
    expect(isFinalRound(0, 2)).toBe(false)
    expect(isFinalRound(1, 2)).toBe(true)
    expect(isFinalRound(4, 5)).toBe(true)
    expect(isFinalRound(5, 5)).toBe(false)
  })
  it('isConfidence', () => {
    expect([0, 1, 2, 3, 4, '2', 1.5].map(isConfidence)).toEqual([
      false,
      true,
      true,
      true,
      false,
      false,
      false,
    ])
  })
  it('counts picks per level', () => {
    expect(confidenceCounts({})).toEqual([0, 0, 0])
    expect(confidenceCounts({ a: 1, b: 3, c: 3 })).toEqual([1, 0, 2])
  })
})

describe('calibration', () => {
  it('is null without all-in answers', () => {
    expect(calibration([])).toBeNull()
    expect(calibration([entry({})])).toBeNull()
    expect(calibration([entry({ confidence: 2, correct: null })])).toBeNull()
  })
  it('averages confidence and accuracy, per level too', () => {
    const c = calibration([
      entry({ confidence: 3, correct: true }),
      entry({ confidence: 3, correct: false }),
      entry({ confidence: 1, correct: true }),
      entry({ confidence: 2, correct: false, answer: null }),
      entry({ correct: true }),
    ])
    expect(c).toEqual({
      answers: 4,
      avgConfidence: 2.25,
      accuracy: 0.5,
      byLevel: [
        { confidence: 1, answers: 1, accuracy: 1 },
        { confidence: 2, answers: 1, accuracy: 0 },
        { confidence: 3, answers: 2, accuracy: 0.5 },
      ],
    })
  })
  it('ignores invalid confidence values', () => {
    expect(calibration([entry({ confidence: 7 })])).toBeNull()
  })
})
