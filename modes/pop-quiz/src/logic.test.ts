import { join } from 'node:path'
import { createRng } from '@afterparty/engine'
import { type Item, loadPack } from '@afterparty/pack-schema'
import { describe, expect, it } from 'vitest'
import {
  allAnswered,
  allPicked,
  createState,
  openAnswers,
  pickConfidence,
  privateView,
  publicView,
  revealMs,
  scoreItem,
  showLeaderboard,
  startItem,
  submitAnswer,
  supportedPowerUps,
} from './logic.ts'

const pack = loadPack(join(import.meta.dirname, '../../../content/examples/bike-gears/pack'))
const mcq = pack.items.filter((i) => i.type === 'mcq').slice(0, 3)
const tf = pack.items.find((i) => i.type === 'truefalse') as Item
const odd = pack.items.find((i) => i.type === 'oddOneOut') as Item
const items = [...mcq, tf, odd]

function fresh() {
  const s = createState(items)
  startItem(s, 0)
  openAnswers(s, 1000, 20_000)
  return s
}

describe('pop-quiz logic', () => {
  it('builds one question per item', () => {
    expect(createState(items).questions).toHaveLength(5)
  })

  it('scores a single fast correct answer at ~1000', () => {
    const s = fresh()
    const q = s.questions[0]!
    expect(submitAnswer(s, 'a', q.correctIndex, 1000)).toBe(true)
    const out = scoreItem(s, ['a'], 2000)
    expect(out.events).toEqual([
      { playerId: 'a', points: 1000, reason: 'correct', itemId: q.itemId },
    ])
    expect(out.log[0]?.correct).toBe(true)
  })

  it('handles many players, wrong answers, no answers and the streak bonus', () => {
    const s = fresh()
    const q0 = s.questions[0]!
    const wrong0 = (q0.correctIndex + 1) % 4
    submitAnswer(s, 'a', q0.correctIndex, 11_000) // half the time → 750
    submitAnswer(s, 'b', wrong0, 2000)
    let out = scoreItem(s, ['a', 'b', 'c'], 21_000)
    expect(out.events.map((e) => [e.playerId, e.points])).toEqual([['a', 750]])
    expect(out.log).toHaveLength(3)
    expect(s.result?.counts[q0.correctIndex]).toBe(1)
    expect(s.result?.counts[wrong0]).toBe(1)
    // second item: a is on a streak of 2 → +50
    startItem(s, 1)
    openAnswers(s, 30_000, 20_000)
    submitAnswer(s, 'a', s.questions[1]!.correctIndex, 30_000)
    out = scoreItem(s, ['a', 'b', 'c'], 40_000)
    expect(out.events[0]?.points).toBe(1050)
  })

  it('ignores duplicate, out-of-range and early submissions', () => {
    const s = createState(items)
    startItem(s, 0)
    expect(submitAnswer(s, 'a', 0, 500)).toBe(false) // before the answer phase
    openAnswers(s, 1000, 20_000)
    expect(submitAnswer(s, 'a', 9, 1500)).toBe(false)
    expect(submitAnswer(s, 'a', 1, 1500)).toBe(true)
    expect(submitAnswer(s, 'a', 2, 1600)).toBe(false)
    expect(s.answers.a?.choice).toBe(1)
    scoreItem(s, ['a'], 3000)
    expect(submitAnswer(s, 'b', 1, 3100)).toBe(false) // after scoring
  })

  it('ends early only when every connected player answered', () => {
    const s = fresh()
    expect(allAnswered(s, [])).toBe(false)
    submitAnswer(s, 'a', 0, 1200)
    expect(allAnswered(s, ['a', 'b'])).toBe(false)
    submitAnswer(s, 'b', 0, 1300)
    expect(allAnswered(s, ['a', 'b'])).toBe(true)
  })

  it('shows "tricky one" longer when everyone is wrong', () => {
    const s = fresh()
    const q = s.questions[0]!
    submitAnswer(s, 'a', (q.correctIndex + 1) % 4, 1200)
    scoreItem(s, ['a'], 2000)
    expect(s.result?.allWrong).toBe(true)
    expect(revealMs(s)).toBe(10_000)
  })

  it('shows the leaderboard every 3rd item and after the last', () => {
    const s = createState(items)
    expect(
      [0, 1, 2, 3, 4].map((i) => {
        startItem(s, i)
        return showLeaderboard(s)
      }),
    ).toEqual([false, false, true, false, true])
  })

  it('never leaks the answer before the reveal (secret test)', () => {
    for (let i = 0; i < items.length; i++) {
      const s = createState(items)
      startItem(s, i)
      const q = s.questions[i]!
      const secrets = [q.explanation, ...(q.reason ? [q.reason] : [])]
      const check = (phase: string) => {
        const json = JSON.stringify(publicView(s, phase, 2))
        for (const secret of secrets) expect(json).not.toContain(secret)
        expect(json).not.toContain('correctIndex')
        const other = JSON.stringify(privateView(s, phase, 'b'))
        expect(other).not.toContain('"choice":0')
      }
      check('question')
      openAnswers(s, 1000, 20_000)
      submitAnswer(s, 'a', 0, 1100)
      check('answer')
      scoreItem(s, ['a', 'b'], 2000)
      const revealed = publicView(s, 'reveal', 2)
      expect(revealed.reveal?.correctIndex).toBe(q.correctIndex)
      expect(revealed.reveal?.explanation).toBe(q.explanation)
      expect(privateView(s, 'reveal', 'a').result).not.toBeNull()
    }
  })
})

describe('pop-quiz all-in (T6.3)', () => {
  function allIn() {
    const s = createState(items, {
      allIn: true,
      conceptName: (id) => pack.pack.concepts.find((c) => c.id === id)?.name,
    })
    startItem(s, 0)
    return s
  }

  it('shows the concept and the pick counts while wagering, never the question', () => {
    const s = allIn()
    const q = s.questions[0]!
    expect(pickConfidence(s, 'a', 3)).toBe(true)
    expect(pickConfidence(s, 'b', 2)).toBe(true)
    expect(pickConfidence(s, 'b', 3)).toBe(true) // may change until the wager ends
    const v = publicView(s, 'wager', 3)
    expect(v.question).toBeNull()
    expect(v.allIn?.counts).toEqual([0, 0, 2])
    expect(v.allIn?.concept).toBeTruthy()
    const json = JSON.stringify(v)
    expect(json).not.toContain(q.prompt)
    expect(json).not.toContain('"a"')
    expect(privateView(s, 'wager', 'a').confidence).toBe(3)
    expect(allPicked(s, ['a', 'b'])).toBe(true)
    expect(allPicked(s, ['a', 'b', 'c'])).toBe(false)
  })

  it('multiplies correct points, costs (m-1) × 500 when wrong or silent, logs confidence', () => {
    const s = allIn()
    const q = s.questions[0]!
    pickConfidence(s, 'a', 3)
    pickConfidence(s, 'b', 2)
    pickConfidence(s, 'c', 3)
    openAnswers(s, 1000, 20_000)
    expect(pickConfidence(s, 'a', 1)).toBe(false) // locked once answers open
    submitAnswer(s, 'a', q.correctIndex, 1000)
    submitAnswer(s, 'b', (q.correctIndex + 1) % 4, 1000)
    submitAnswer(s, 'd', (q.correctIndex + 1) % 4, 1000) // no pick = 1×, no penalty
    const out = scoreItem(s, ['a', 'b', 'c', 'd'], 2000)
    expect(out.events).toEqual([
      { playerId: 'a', points: 3000, reason: 'correct', itemId: q.itemId },
      { playerId: 'b', points: -500, reason: 'all-in', itemId: q.itemId },
      { playerId: 'c', points: -1000, reason: 'all-in', itemId: q.itemId },
    ])
    expect(out.log.map((l) => [l.playerId, l.confidence, l.points])).toEqual([
      ['a', 3, 3000],
      ['b', 2, -500],
      ['c', 3, -1000],
      ['d', 1, 0],
    ])
    expect(privateView(s, 'reveal', 'c').result?.points).toBe(-1000)
  })

  it('ignores picks outside an all-in round and logs no confidence there', () => {
    const s = fresh()
    expect(pickConfidence(s, 'a', 3)).toBe(false)
    submitAnswer(s, 'a', s.questions[0]!.correctIndex, 1000)
    const out = scoreItem(s, ['a'], 2000)
    expect(out.log[0]?.confidence).toBeUndefined()
    expect(publicView(s, 'answer', 1).allIn).toBeNull()
  })
})

describe('pop-quiz power-ups (T6.2)', () => {
  it('offers fifty-fifty only with a 4-option question', () => {
    expect(supportedPowerUps(items)).toEqual(['fifty-fifty', 'shield', 'double'])
    expect(supportedPowerUps([tf])).toEqual(['shield', 'double'])
    expect(supportedPowerUps([])).toEqual(['shield', 'double'])
  })

  it('double doubles the first correct answer once', () => {
    const s = createState(items, { powerUps: { a: 'double' } })
    startItem(s, 0)
    openAnswers(s, 1000, 20_000)
    submitAnswer(s, 'a', s.questions[0]!.correctIndex, 1000)
    expect(scoreItem(s, ['a'], 2000).events[0]?.points).toBe(2000)
    expect(privateView(s, 'reveal', 'a').result?.powerUp).toBe('double')
    startItem(s, 1)
    openAnswers(s, 3000, 20_000)
    submitAnswer(s, 'a', s.questions[1]!.correctIndex, 3000)
    expect(scoreItem(s, ['a'], 4000).events[0]?.points).toBe(1050)
    expect(privateView(s, 'answer', 'a').powerUp).toEqual({ id: 'double', used: true })
  })

  it('shield keeps the streak on one miss', () => {
    const s = createState(items, { powerUps: { a: 'shield' } })
    const play = (i: number, right: boolean) => {
      startItem(s, i)
      openAnswers(s, 1000, 20_000)
      const q = s.questions[i]!
      submitAnswer(s, 'a', right ? q.correctIndex : (q.correctIndex + 1) % q.options.length, 1000)
      return scoreItem(s, ['a'], 2000)
    }
    play(0, true)
    play(1, false)
    expect(s.streak.a).toBe(1)
    expect(s.result?.powerUp.a).toBe('shield')
    expect(play(2, true).events[0]?.points).toBe(1050) // streak 2
    play(3, false)
    expect(s.streak.a).toBe(0) // only once
  })

  it('fifty-fifty hides two wrong options privately and refuses them', () => {
    const s = createState(items, { powerUps: { a: 'fifty-fifty' } })
    startItem(s, 0, createRng(7))
    const q = s.questions[0]!
    const removed = s.removed.a ?? []
    expect(removed).toHaveLength(2)
    expect(removed).not.toContain(q.correctIndex)
    expect(privateView(s, 'answer', 'a').removed).toEqual(removed)
    expect(privateView(s, 'answer', 'b').removed).toEqual([])
    openAnswers(s, 1000, 20_000)
    expect(submitAnswer(s, 'a', removed[0]!, 1000)).toBe(false)
    expect(submitAnswer(s, 'a', q.correctIndex, 1000)).toBe(true)
    // stable per player and item
    const again = createState(items, { powerUps: { a: 'fifty-fifty' } })
    startItem(again, 0, createRng(7))
    expect(again.removed.a).toEqual(removed)
    // true/false: nothing to remove
    startItem(s, 3, createRng(7))
    expect(s.removed.a).toBeUndefined()
  })

  it('never puts power-ups or fifty-fifty into the public view (secret test)', () => {
    const s = createState(items, { powerUps: { a: 'fifty-fifty', b: 'double', c: 'shield' } })
    for (let i = 0; i < s.questions.length; i++) {
      startItem(s, i, createRng(i))
      openAnswers(s, 1000, 20_000)
      for (const phase of ['question', 'answer']) {
        const json = JSON.stringify(publicView(s, phase, 3))
        for (const word of ['fifty', 'removed', 'double', 'shield', 'powerUp'])
          expect(json).not.toContain(word)
      }
      submitAnswer(s, 'b', s.questions[i]!.correctIndex, 1000)
      scoreItem(s, ['a', 'b', 'c'], 2000)
      const json = JSON.stringify(publicView(s, 'reveal', 3))
      for (const word of ['fifty', 'removed', 'double', 'shield', 'powerUp'])
        expect(json).not.toContain(word)
    }
  })
})
