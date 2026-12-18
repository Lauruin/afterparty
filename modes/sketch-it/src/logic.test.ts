import { join } from 'node:path'
import { createRng } from '@afterparty/engine'
import { loadPack } from '@afterparty/pack-schema'
import { describe, expect, it } from 'vitest'
import {
  CHOICES,
  createState,
  current,
  DRAW_MS,
  draw,
  drawDone,
  guess,
  hintPattern,
  MAX_TURNS,
  pickTerm,
  privateView,
  publicView,
  type SketchState,
  scoreTurn,
  startDraw,
  startPick,
} from './logic.ts'

const pack = loadPack(join(import.meta.dirname, '../../../content/examples/bike-gears/pack'))
const items = pack.items.filter((i) => i.type === 'term')
const players = ['a', 'b', 'c']

function drawing(): SketchState {
  const s = createState(items, players.length)
  startPick(s, 0, players, createRng(1))
  pickTerm(s, s.drawer!, 1)
  startDraw(s, 1000, DRAW_MS)
  return s
}

describe('sketch-it logic', () => {
  it('plans min(players, 6) turns with up to 3 options each', () => {
    expect(createState(items, 3).turns).toHaveLength(Math.min(3, items.length))
    const big = createState(items, 50)
    expect(big.turns.length).toBeLessThanOrEqual(MAX_TURNS)
    for (const t of big.turns) expect(t.options.length).toBeLessThanOrEqual(CHOICES)
  })

  it('never offers a term again once it was offered, for any small pool', () => {
    for (let n = 1; n <= items.length; n++) {
      for (const p of [1, 2, 3, 6, 10]) {
        const s = createState(items.slice(0, n), p)
        const ids = s.turns.flatMap((t) => t.options.map((o) => o.itemId))
        expect(new Set(ids).size).toBe(ids.length)
        expect(s.turns.length).toBeLessThanOrEqual(n)
        for (const t of s.turns) expect(t.options.length).toBeGreaterThan(0)
      }
    }
  })

  it('a two-term pool with three players gives two turns of one option', () => {
    const s = createState(items.slice(0, 2), 3)
    expect(s.turns.map((t) => t.options.length)).toEqual([1, 1])
  })

  it('only the drawer picks; time-out picks the first option', () => {
    const s = createState(items, 3)
    startPick(s, 0, players, createRng(2))
    const other = players.find((p) => p !== s.drawer)!
    expect(pickTerm(s, other, 0)).toBe(false)
    expect(pickTerm(s, s.drawer!, 9)).toBe(false)
    startDraw(s, 1000, DRAW_MS)
    expect(s.chosen).toBe(0)
  })

  it('accepts strokes only from the drawer while drawing; undo and clear', () => {
    const s = drawing()
    const other = players.find((p) => p !== s.drawer)!
    const chunk = { id: 1, c: 0, w: 1, p: [10, 10, 20, 20] }
    expect(draw(s, other, { type: 'chunk', chunk })).toBe(false)
    expect(draw(s, s.drawer!, { type: 'chunk', chunk })).toBe(true)
    expect(draw(s, s.drawer!, { type: 'chunk', chunk: { ...chunk, id: 2 } })).toBe(true)
    draw(s, s.drawer!, { type: 'undo' })
    expect(s.drawing).toHaveLength(1)
    draw(s, s.drawer!, { type: 'clear' })
    expect(s.drawing).toHaveLength(0)
  })

  it('guessing and scoring like dont-say-it', () => {
    const s = drawing()
    const word = current(s)!.word
    const [g1, g2] = players.filter((p) => p !== s.drawer) as [string, string]
    expect(guess(s, s.drawer!, word, 1100)).toBe('ignored')
    expect(guess(s, g1, word, 1000 + 30_000)).toBe('correct')
    expect(drawDone(s, players)).toBe(false)
    expect(guess(s, g2, word, 1000 + 60_000)).toBe('correct')
    expect(drawDone(s, players)).toBe(true)
    const out = scoreTurn(s, players, 62_000)
    const pts = Object.fromEntries(out.events.map((e) => [e.playerId, e.points]))
    expect(pts[g1]).toBe(500)
    expect(pts[g2]).toBe(300)
    expect(pts[s.drawer!]).toBe(400)
  })

  it('hints: blanks, then letters at 50 % and 75 %, none for short words', () => {
    expect(hintPattern('Chainring', 'x', 0, 60_000)).toBe('_ _ _ _ _ _ _ _ _')
    const one = hintPattern('Chainring', 'x', 30_000, 60_000)
    const two = hintPattern('Chainring', 'x', 45_000, 60_000)
    expect(one.replace(/[_ ]/g, '')).toHaveLength(1)
    expect(two.replace(/[_ ]/g, '')).toHaveLength(2)
    expect(hintPattern('Cog', 'x', 59_000, 60_000)).toBe('_ _ _')
    expect(hintPattern('Big cog', 'x', 0, 60_000)).toBe('_ _ _   _ _ _')
  })

  it('secret test: the word is only on the drawer phone and at reveal', () => {
    const s = createState(items, 3)
    startPick(s, 0, players, createRng(3))
    const opts = s.turns[0]!.options.map((o) => o.word)
    const guessers = players.filter((p) => p !== s.drawer)
    for (const w of opts) {
      expect(JSON.stringify(publicView(s, 'pick', 1000))).not.toContain(w)
      for (const g of guessers) expect(JSON.stringify(privateView(s, 'pick', g))).not.toContain(w)
    }
    expect(JSON.stringify(privateView(s, 'pick', s.drawer!))).toContain(opts[0]!)
    pickTerm(s, s.drawer!, 0)
    startDraw(s, 1000, DRAW_MS)
    const word = current(s)!.word
    expect(JSON.stringify(publicView(s, 'draw', 1000 + 59_000))).not.toContain(word)
    scoreTurn(s, players, 2000)
    expect(publicView(s, 'reveal', 2000)?.reveal?.word).toBe(word)
  })
})
