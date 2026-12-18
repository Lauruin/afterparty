import { join } from 'node:path'
import { createRng } from '@afterparty/engine'
import { loadPack } from '@afterparty/pack-schema'
import { describe, expect, it } from 'vitest'
import {
  BUZZ_PENALTY,
  buzz,
  createState,
  type DontState,
  explainDone,
  guess,
  MAX_TURNS,
  privateView,
  publicView,
  scoreTurn,
  startExplain,
  startReady,
} from './logic.ts'
import { dontSayIt } from './server.ts'

const pack = loadPack(join(import.meta.dirname, '../../../content/examples/bike-gears/pack'))
const items = pack.items.filter((i) => i.type === 'term')

function ready(players = ['a', 'b', 'c']): DontState {
  const s = createState(items, players.length)
  startReady(s, 0, players, createRng(1))
  startExplain(s, 1000, 45_000)
  return s
}

describe('dont-say-it logic', () => {
  it('plans min(players, 5) turns and rotates explainers', () => {
    expect(createState(items, 3).tasks.length).toBe(Math.min(3, items.length))
    expect(createState(items, 40).tasks.length).toBe(Math.min(MAX_TURNS, items.length))
    const s = createState(items, 3)
    const rng = createRng(2)
    const who = [0, 1, 2].map((i) => {
      startReady(s, i, ['a', 'b', 'c'], rng)
      return s.explainer
    })
    expect(new Set(who).size).toBe(3)
  })

  it('never repeats a term across turns, even with a tiny pool', () => {
    for (let n = 1; n <= items.length; n++) {
      const ids = createState(items.slice(0, n), 10).tasks.map((t) => t.itemId)
      expect(new Set(ids).size).toBe(ids.length)
      expect(ids.length).toBeLessThanOrEqual(n)
    }
  })

  it('scores solvers by speed and the explainer per solver, minus buzzes', () => {
    const s = ready()
    const task = s.tasks[0]!
    const guessers = ['a', 'b', 'c'].filter((id) => id !== s.explainer)
    const [g1, g2] = guessers as [string, string]
    expect(guess(s, s.explainer!, task.word, 1100)).toBe('ignored')
    expect(guess(s, g1, 'something else entirely', 1200)).toBe('wrong')
    expect(guess(s, g1, task.word, 1000 + 22_500)).toBe('correct')
    expect(explainDone(s, ['a', 'b', 'c'])).toBe(false)
    expect(guess(s, g2, task.word.toUpperCase(), 2000)).toBe('correct')
    expect(explainDone(s, ['a', 'b', 'c'])).toBe(true)
    buzz(s)
    const out = scoreTurn(s, ['a', 'b', 'c'], 30_000)
    const pts = Object.fromEntries(out.events.map((e) => [e.playerId, e.points]))
    expect(pts[g1]).toBe(500)
    expect(pts[g2]).toBe(980)
    expect(pts[s.explainer!]).toBe(400 + BUZZ_PENALTY)
    expect(out.log).toHaveLength(2)
  })

  it('secret test: the word is only on the explainer phone and at reveal', () => {
    const s = ready()
    const word = s.tasks[0]!.word
    for (const phase of ['ready', 'explain']) {
      expect(JSON.stringify(publicView(s, phase))).not.toContain(word)
      for (const id of ['a', 'b', 'c'].filter((x) => x !== s.explainer))
        expect(JSON.stringify(privateView(s, phase, id))).not.toContain(word)
    }
    expect(JSON.stringify(privateView(s, 'explain', s.explainer!))).toContain(word)
    // Guesses are never public.
    const g = ['a', 'b', 'c'].find((x) => x !== s.explainer)!
    guess(s, g, 'my secret guess', 1500)
    expect(JSON.stringify(publicView(s, 'explain'))).not.toContain('my secret guess')
    scoreTurn(s, ['a', 'b', 'c'], 2000)
    expect(publicView(s, 'reveal')?.reveal?.word).toBe(word)
  })

  it('reports close and wrong guesses privately', () => {
    const s = ready()
    const g = ['a', 'b', 'c'].find((x) => x !== s.explainer)!
    guess(s, g, 'zzzzzz', 1200)
    expect(privateView(s, 'explain', g)).toMatchObject({ role: 'guesser', last: 'wrong', n: 1 })
  })

  it('the guess window follows a live pace change (T7.16)', () => {
    const s = ready() // 45 s from t=1000
    const task = s.tasks[0]!
    const [g1, g2] = ['a', 'b', 'c'].filter((id) => id !== s.explainer) as [string, string]
    // 20 s in, the presenter gives more time: 25 s left become 50 s.
    dontSayIt.onTimerChange?.({} as never, s, 'reveal', { fromMs: 25_000, toMs: 50_000 })
    expect(s.turn?.limitMs).toBe(45_000) // other phases: untouched
    dontSayIt.onTimerChange?.({} as never, s, 'explain', { fromMs: 25_000, toMs: 50_000 })
    expect(s.turn?.limitMs).toBe(70_000)
    expect(guess(s, g1, task.word, 1000 + 60_000)).toBe('correct') // after the old limit
    expect(guess(s, g2, task.word, 1000 + 70_001)).toBe('ignored')
  })
})
