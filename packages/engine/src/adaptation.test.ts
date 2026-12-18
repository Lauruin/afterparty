import { describe, expect, it } from 'vitest'
import { type ConceptAccuracy, conceptAccuracy, pickRecapConcept, recapView } from './adaptation.ts'
import type { AnswerLogEntry } from './types.ts'

function entry(roundIndex: number, itemId: string, correct: boolean | null): AnswerLogEntry {
  return {
    roundIndex,
    modeId: 'm',
    itemId,
    playerId: 'p',
    answer: 0,
    correct,
    elapsedMs: 1000,
    points: 0,
    at: 0,
  }
}

const items = new Map([
  ['a', { conceptIds: ['c-01'] }],
  ['b', { conceptIds: ['c-01', 'c-02'] }],
  ['c', { conceptIds: ['c-02'] }],
])

describe('conceptAccuracy', () => {
  it('counts each judged answer for all concepts of its item', () => {
    const acc = conceptAccuracy(
      [entry(0, 'a', true), entry(0, 'b', false), entry(0, 'b', false), entry(0, 'c', true)],
      items,
      0,
    )
    expect(acc).toContainEqual({ conceptId: 'c-01', judged: 3, correct: 1, accuracy: 1 / 3 })
    expect(acc).toContainEqual({ conceptId: 'c-02', judged: 3, correct: 1, accuracy: 1 / 3 })
  })

  it('ignores opinion answers, other rounds and unknown items', () => {
    const acc = conceptAccuracy(
      [entry(0, 'a', null), entry(1, 'a', false), entry(0, 'zzz', false)],
      items,
      0,
    )
    expect(acc).toEqual([])
  })
})

describe('pickRecapConcept', () => {
  const concepts = [
    { id: 'c-01', importance: 3 as const },
    { id: 'c-02', importance: 2 as const },
    { id: 'c-03', importance: 1 as const },
  ]
  const acc = (conceptId: string, accuracy: number): ConceptAccuracy => ({
    conceptId,
    judged: 10,
    correct: accuracy * 10,
    accuracy,
  })

  it('picks the weakest important concept below 50 %', () => {
    expect(pickRecapConcept([acc('c-01', 0.4), acc('c-02', 0.1)], concepts)).toBe('c-02')
  })

  it('needs accuracy strictly below 50 % and importance >= 2', () => {
    expect(pickRecapConcept([acc('c-01', 0.5)], concepts)).toBeNull()
    expect(pickRecapConcept([acc('c-03', 0)], concepts)).toBeNull()
    expect(pickRecapConcept([acc('c-99', 0)], concepts)).toBeNull()
    expect(pickRecapConcept([], concepts)).toBeNull()
  })

  it('breaks ties by importance, then id, and skips recapped concepts', () => {
    expect(pickRecapConcept([acc('c-02', 0.2), acc('c-01', 0.2)], concepts)).toBe('c-01')
    expect(pickRecapConcept([acc('c-01', 0.2)], concepts, new Set(['c-01']))).toBeNull()
  })
})

describe('recapView', () => {
  it('carries name, explanation and the first slide', () => {
    const c = { id: 'c-01', name: 'N', summary: 'S', importance: 3 as const, slides: [4, 5] }
    expect(recapView(c)).toEqual({ conceptId: 'c-01', name: 'N', explanation: 'S', slide: 4 })
    expect(recapView({ ...c, slides: [] })).not.toHaveProperty('slide')
  })
})
