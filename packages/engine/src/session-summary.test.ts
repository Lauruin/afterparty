import { describe, expect, it } from 'vitest'
import { summarizeSession } from './session-summary.ts'
import type { AnswerLogEntry } from './types.ts'

function entry(
  roundIndex: number,
  itemId: string,
  playerId: string,
  correct: boolean | null,
  elapsedMs: number | null = 1000,
): AnswerLogEntry {
  return {
    roundIndex,
    modeId: 'm',
    itemId,
    playerId,
    answer: 0,
    correct,
    elapsedMs,
    points: 0,
    at: 0,
  }
}

describe('summarizeSession', () => {
  it('computes correct rate and no-answer counts', () => {
    const s = summarizeSession({
      rounds: [{ modeId: 'pop-quiz', itemIds: ['a', 'b'] }],
      playerCount: 3,
      log: [
        entry(0, 'a', 'p1', true),
        entry(0, 'a', 'p2', false),
        entry(0, 'a', 'p3', true),
        entry(0, 'b', 'p1', true),
        entry(0, 'b', 'p2', false, null),
      ],
    })
    expect(s.items[0]).toMatchObject({ answered: 3, correct: 2, noAnswer: 0 })
    expect(s.items[1]).toMatchObject({ answered: 1, judged: 2, correct: 1, noAnswer: 2 })
    expect(s.rounds[0]?.noAnswer).toBe(2)
    expect(s.rounds[0]?.timeoutRate).toBeCloseTo(2 / 6)
    expect(s.correctRate).toBeCloseTo(3 / 5)
  })

  it('does not count unseen items of skipped rounds as time-outs', () => {
    const s = summarizeSession({
      rounds: [{ modeId: 'label-it', itemIds: ['x'] }],
      playerCount: 4,
      log: [],
      skippedRounds: [0],
    })
    expect(s.rounds[0]).toMatchObject({ skipped: true, noAnswer: 0, correctRate: null })
  })

  it('treats unjudged (co-op) answers as answered only', () => {
    const s = summarizeSession({
      rounds: [{ modeId: 'piece-together', itemIds: ['p'] }],
      playerCount: 2,
      log: [entry(0, 'p', 'p1', null), entry(0, 'p', 'p2', null)],
    })
    expect(s.items[0]).toMatchObject({ answered: 2, judged: 0, correctRate: null, noAnswer: 0 })
  })
})
