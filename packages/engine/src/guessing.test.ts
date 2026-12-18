import { describe, expect, it } from 'vitest'
import {
  allSolved,
  guesserPoints,
  MAX_ATTEMPTS,
  nextPerformer,
  performerPoints,
  startGuessTurn,
  submitGuess,
} from './guessing.ts'
import { createRng } from './rng.ts'

describe('guessing', () => {
  it('prefers players who have not performed yet', () => {
    const rng = createRng(1)
    for (let i = 0; i < 20; i++) expect(nextPerformer(['a', 'b', 'c'], ['a', 'b'], rng)).toBe('c')
    expect(['a', 'b']).toContain(nextPerformer(['a', 'b'], ['a', 'b'], rng))
    expect(nextPerformer([], [], rng)).toBeNull()
  })

  it('checks guesses privately: correct, close, wrong, ignored', () => {
    const t = startGuessTurn('p', ['Übersetzung', 'translation'], 1000, 45_000)
    expect(submitGuess(t, 'p', 'Übersetzung', 1100)).toBe('ignored')
    expect(submitGuess(t, 'a', 'banana', 1100)).toBe('wrong')
    expect(submitGuess(t, 'a', 'Ubersetzunk', 1200)).toBe('correct')
    expect(submitGuess(t, 'a', 'Übersetzung', 1300)).toBe('ignored')
    expect(submitGuess(t, 'b', 'translaton', 1400)).toBe('correct')
    expect(submitGuess(t, 'c', 'translaxxon', 1400)).toBe('close')
    expect(submitGuess(t, 'c', 'translation', 50_000)).toBe('ignored')
    expect(t.solves.map((s) => s.playerId)).toEqual(['a', 'b'])
    expect(allSolved(t, ['p', 'a', 'b'])).toBe(true)
    expect(allSolved(t, ['p', 'a', 'b', 'c'])).toBe(false)
  })

  it('caps attempts', () => {
    const t = startGuessTurn('p', ['word'], 0, 45_000)
    for (let i = 0; i < MAX_ATTEMPTS; i++) submitGuess(t, 'a', 'nope', 1)
    expect(submitGuess(t, 'a', 'word', 2)).toBe('ignored')
  })

  it('scores per spec', () => {
    expect(guesserPoints(0, 45_000)).toBe(1000)
    expect(guesserPoints(22_500, 45_000)).toBe(500)
    expect(guesserPoints(44_000, 45_000)).toBe(300)
    expect(performerPoints(3)).toBe(600)
    expect(performerPoints(30)).toBe(2000)
  })
})
