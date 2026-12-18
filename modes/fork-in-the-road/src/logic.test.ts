import { join } from 'node:path'
import { type Item, loadPack } from '@afterparty/pack-schema'
import { describe, expect, it } from 'vitest'
import {
  allChosen,
  buildForks,
  createState,
  decideRisk,
  ensureRunners,
  finishRun,
  openChoices,
  privateView,
  publicView,
  resolveFork,
  startFork,
  submitChoice,
} from './logic.ts'

const pack = loadPack(join(import.meta.dirname, '../../../content/examples/bike-gears/pack'))
const quiz = pack.items.filter((i) => i.type === 'mcq' || i.type === 'truefalse')
const easy = quiz.filter((i) => i.difficulty !== 3).slice(0, 5)
const hard = quiz.filter((i) => i.difficulty === 3).slice(0, 2)
const items: Item[] = [...easy, ...hard]

function setup(players = ['a', 'b', 'c']) {
  const s = createState(items)
  ensureRunners(s, players)
  return s
}

function play(
  s: ReturnType<typeof setup>,
  i: number,
  answers: Record<string, 'right' | 'wrong'>,
  now = 1000,
) {
  startFork(s, i)
  openChoices(s, now, 20_000)
  for (const [id, how] of Object.entries(answers)) {
    const q =
      s.shortcutTakers[id] && s.forks[i]?.shortcut ? s.forks[i]!.shortcut! : s.forks[i]!.question
    const n = q.options.length
    submitChoice(s, id, how === 'right' ? q.correctIndex : (q.correctIndex + 1) % n, now)
  }
  return resolveFork(s, Object.keys(s.runners), now + 100)
}

describe('fork-in-the-road logic', () => {
  it('puts difficulty-3 items on every 3rd fork as shortcuts', () => {
    const forks = buildForks(items)
    expect(forks[2]?.shortcut?.difficulty).toBe(3)
    expect(forks[0]?.shortcut).toBeNull()
    expect(forks.length + forks.filter((f) => f.shortcut).length).toBe(items.length)
  })

  it('wrong branch → fall; ghosts earn half; two in a row revive', () => {
    const s = setup()
    let out = play(s, 0, { a: 'right', b: 'wrong' })
    expect(s.runners.a?.alive).toBe(true)
    expect(s.runners.b?.alive).toBe(false)
    expect(s.runners.c?.alive).toBe(false) // no answer counts as wrong
    expect(out.events.find((e) => e.playerId === 'a')?.points).toBe(1000)
    out = play(s, 1, { a: 'right', b: 'right', c: 'wrong' })
    // a: streak 2 → 1050; b ghost: (1000 + 0) × 0.5 = 500
    expect(out.events.find((e) => e.playerId === 'a')?.points).toBe(1050)
    expect(out.events.find((e) => e.playerId === 'b')?.points).toBe(500)
    expect(s.runners.b?.alive).toBe(false)
    play(s, 2, { a: 'right', b: 'right' })
    expect(s.runners.b?.alive).toBe(true)
    expect(s.outcome?.revived).toContain('b')
  })

  it('everyone falling revives everyone', () => {
    const s = setup(['a', 'b'])
    play(s, 0, { a: 'wrong', b: 'wrong' })
    expect(s.outcome?.everyoneGhost).toBe(true)
    expect(Object.values(s.runners).every((r) => r.alive)).toBe(true)
  })

  it('shortcut: 1.5× points and a jump ahead, or a fall', () => {
    const s = setup(['a', 'b', 'c'])
    play(s, 0, { a: 'right', b: 'right', c: 'right' })
    play(s, 1, { a: 'right', b: 'right', c: 'right' })
    startFork(s, 2)
    expect(decideRisk(s, 'a', true)).toBe(true)
    expect(decideRisk(s, 'a', false)).toBe(false) // first decision is final
    decideRisk(s, 'b', true)
    decideRisk(s, 'c', false)
    const before = s.runners.a?.progress ?? 0
    openChoices(s, 1000, 20_000)
    const sc = s.forks[2]!.shortcut!
    submitChoice(s, 'a', sc.correctIndex, 1000)
    submitChoice(s, 'b', (sc.correctIndex + 1) % sc.options.length, 1000)
    submitChoice(s, 'c', s.forks[2]!.question.correctIndex, 1000)
    const out = resolveFork(s, ['a', 'b', 'c'], 1100)
    // a: streak 3 → (1000 + 100) × 1.5
    expect(out.events.find((e) => e.playerId === 'a')?.points).toBe(1650)
    expect(s.runners.a?.progress).toBe(before + 2)
    expect(s.runners.b?.alive).toBe(false)
    const pa = privateView(s, 'reveal', 'a')
    expect(pa.result?.correct).toBe(true)
  })

  it('ignores invalid and duplicate answers and ends early', () => {
    const s = setup(['a', 'b'])
    startFork(s, 0)
    expect(submitChoice(s, 'a', 0, 500)).toBe(false) // not open yet
    openChoices(s, 1000, 20_000)
    expect(submitChoice(s, 'a', 7, 1100)).toBe(false)
    expect(submitChoice(s, 'a', 0, 1100)).toBe(true)
    expect(submitChoice(s, 'a', 1, 1200)).toBe(false)
    expect(allChosen(s, ['a', 'b'])).toBe(false)
    submitChoice(s, 'b', 1, 1300)
    expect(allChosen(s, ['a', 'b'])).toBe(true)
  })

  it('survivors get +300 at the end', () => {
    const s = setup(['a', 'b'])
    play(s, 0, { a: 'right', b: 'wrong' })
    const ev = finishRun(s)
    expect(ev).toEqual([{ playerId: 'a', points: 300, reason: 'survivor' }])
    expect(finishRun(s)).toEqual([])
  })

  it('never leaks answers before the collapse (secret test)', () => {
    const s = setup(['a', 'b'])
    for (let i = 0; i < s.forks.length; i++) {
      startFork(s, i)
      const f = s.forks[i]!
      const secrets = [f.question.explanation, ...(f.shortcut ? [f.shortcut.explanation] : [])]
      if (f.shortcut) decideRisk(s, 'a', true)
      for (const phase of ['risk', 'approach', 'choose']) {
        if (phase === 'choose') {
          openChoices(s, 1000, 20_000)
          submitChoice(s, 'a', 0, 1100)
        }
        const pub = JSON.stringify(publicView(s, phase))
        for (const x of secrets) expect(pub).not.toContain(x)
        expect(pub).not.toContain('correctIndex')
        expect(pub).not.toContain('"choice"') // no per-player choice
        const other = JSON.stringify(privateView(s, phase, 'b'))
        expect(other).not.toContain('correct')
        if (f.shortcut) {
          // the shortcut question only goes to the taker
          expect(JSON.stringify(privateView(s, phase, 'b'))).not.toContain(f.shortcut.prompt)
        }
      }
      resolveFork(s, ['a', 'b'], 2000)
      expect(publicView(s, 'collapse').outcome?.correctIndex).toBe(f.question.correctIndex)
    }
  })
})
