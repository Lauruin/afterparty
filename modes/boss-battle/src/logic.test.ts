import { join } from 'node:path'
import { loadPack } from '@afterparty/pack-schema'
import { describe, expect, it } from 'vitest'
import {
  allAnswered,
  closeAnswers,
  createState,
  GREEN_ZONE,
  HP_PER_PLAYER_ITEM,
  markerAt,
  openAnswers,
  pickBossSlide,
  privateView,
  publicView,
  QTE_PERIOD_MS,
  qteMultiplier,
  resolveItem,
  startItem,
  startQte,
  submitAnswer,
  tapQte,
} from './logic.ts'

const pack = loadPack(join(import.meta.dirname, '../../../content/examples/bike-gears/pack'))
const items = pack.items.filter((i) => i.type === 'mcq' || i.type === 'truefalse').slice(0, 6)

function setup(players = ['a', 'b'], qteEnabled = true) {
  return createState(items, players, { qteEnabled, pack })
}

function answerAll(s: ReturnType<typeof setup>, i: number, how: Record<string, 'right' | 'wrong'>) {
  startItem(s, i)
  openAnswers(s, 1000, 20_000)
  const q = s.questions[i]!
  for (const [id, h] of Object.entries(how)) {
    submitAnswer(
      s,
      id,
      h === 'right' ? q.correctIndex : (q.correctIndex + 1) % q.options.length,
      1000,
    )
  }
  closeAnswers(s)
}

describe('boss-battle logic', () => {
  it('HP = players × items × 600 and the boss is the wordiest slide', () => {
    const s = setup(['a', 'b', 'c'])
    expect(s.bossMaxHp).toBe(3 * items.length * HP_PER_PLAYER_ITEM)
    expect(s.bossSlide).toBe(pickBossSlide(pack, items))
    expect(s.bossSlide).not.toBeNull()
  })

  it('timing game: green ×1.5, yellow ×1.25, miss ×1', () => {
    expect(markerAt(QTE_PERIOD_MS / 2)).toBeCloseTo(0.5)
    expect(markerAt(QTE_PERIOD_MS * 1.5)).toBeCloseTo(0.5)
    expect(qteMultiplier(0.5)).toBe(1.5)
    expect(qteMultiplier(0.35)).toBe(1.25)
    expect(qteMultiplier(0.05)).toBe(1)
    const s = setup(['a', 'b'])
    answerAll(s, 0, { a: 'right', b: 'wrong' })
    startQte(s, 10_000)
    expect(tapQte(s, 'b', 10_600)).toBeNull() // wrong answerers do not play
    expect(tapQte(s, 'a', 10_000 + QTE_PERIOD_MS / 2)).toBe(1.5)
    expect(tapQte(s, 'a', 10_000)).toBeNull() // first tap counts
    const out = resolveItem(s, 20_000)
    expect(out.events.find((e) => e.playerId === 'a')?.points).toBe(1500)
    expect(s.hearts.b).toBe(2)
    expect(s.bossHp).toBe(s.bossMaxHp - 1500)
  })

  it('without the timing game every correct answer counts ×1.25', () => {
    const s = setup(['a'], false)
    answerAll(s, 0, { a: 'right' })
    const out = resolveItem(s, 2000)
    expect(out.events[0]?.points).toBe(1250)
  })

  it('downed players deal half damage; 80% correct revives them', () => {
    const s = setup(['a', 'b'], false)
    for (let i = 0; i < 3; i++) {
      answerAll(s, i, { a: 'right', b: 'wrong' })
      resolveItem(s, 2000)
    }
    expect(s.hearts.b).toBe(0)
    answerAll(s, 3, { a: 'wrong', b: 'right' })
    const out = resolveItem(s, 2000)
    // b: 1000 × 1.25 × 0.5
    expect(out.events.find((e) => e.playerId === 'b')?.points).toBe(630)
    answerAll(s, 4, { a: 'right', b: 'right' })
    resolveItem(s, 2000)
    expect(s.hearts.b).toBe(1)
    expect(s.outcome?.revivedAll).toBe(true)
  })

  it('victory gives +500 to everyone and ends the fight', () => {
    const s = setup(['a'], false)
    s.bossHp = 100
    answerAll(s, 0, { a: 'right' })
    const out = resolveItem(s, 2000)
    expect(s.defeated).toBe(true)
    expect(out.events.filter((e) => e.reason === 'victory')).toHaveLength(1)
  })

  it('ignores late, duplicate and invalid answers', () => {
    const s = setup(['a', 'b'])
    startItem(s, 0)
    expect(submitAnswer(s, 'a', 0, 500)).toBe(false)
    openAnswers(s, 1000, 20_000)
    expect(submitAnswer(s, 'a', 9, 1100)).toBe(false)
    expect(submitAnswer(s, 'a', 0, 1100)).toBe(true)
    expect(submitAnswer(s, 'a', 1, 1100)).toBe(false)
    expect(allAnswered(s, ['a', 'b'])).toBe(false)
    startQte(s, 5000)
    expect(submitAnswer(s, 'b', 0, 5100)).toBe(false)
  })

  it('never leaks the answer before resolve (secret test)', () => {
    const s = setup(['a', 'b'])
    for (let i = 0; i < s.questions.length; i++) {
      const q = s.questions[i]!
      startItem(s, i)
      for (const phase of ['attack', 'answer', 'qte']) {
        if (phase === 'answer') {
          openAnswers(s, 1000, 20_000)
          submitAnswer(s, 'a', q.correctIndex, 1100)
        }
        if (phase === 'qte') {
          closeAnswers(s)
          startQte(s, 2000)
        }
        const pub = JSON.stringify(publicView(s, phase, 2))
        expect(pub).not.toContain(q.explanation)
        expect(pub).not.toContain('correctIndex')
        expect(pub).not.toContain('"choice"')
        expect(JSON.stringify(privateView(s, phase, 'b'))).not.toContain('result":{')
      }
      expect(privateView(s, 'qte', 'a').qte?.green).toEqual(GREEN_ZONE)
      expect(privateView(s, 'qte', 'b').qte).toBeNull()
      resolveItem(s, 3000)
      expect(publicView(s, 'resolve', 2).outcome?.correctIndex).toBe(q.correctIndex)
      if (s.defeated) break
    }
  })
})
