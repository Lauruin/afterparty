import { join } from 'node:path'
import { createRng } from '@afterparty/engine'
import { loadPack } from '@afterparty/pack-schema'
import { describe, expect, it } from 'vitest'
import {
  createState,
  deal,
  place,
  privateView,
  publicView,
  scorePuzzle,
  startPuzzle,
} from './logic.ts'

const pack = loadPack(join(import.meta.dirname, '../../../content/examples/bike-gears/pack'))
const items = pack.items.filter((i) => i.type === 'puzzle')

function fresh(players: string[]) {
  const rng = createRng(9)
  const s = createState(items, pack, rng)
  startPuzzle(s, 0, 1000, 90_000)
  deal(s, players, rng)
  return s
}

describe('piece-together logic', () => {
  it('deals every piece, 1 to 4 per player', () => {
    const s = fresh(['a', 'b', 'c'])
    const n = s.puzzles[0]!.pieces.length
    const all = Object.values(s.hands).flat()
    expect(new Set(all).size).toBe(Math.min(n, 12))
    for (const h of Object.values(s.hands)) expect(h.length).toBeGreaterThanOrEqual(1)
  })

  it('shares pieces when there are more players than pieces', () => {
    const players = Array.from({ length: 20 }, (_, i) => `p${i}`)
    const s = fresh(players)
    for (const id of players) expect(s.hands[id]).toHaveLength(1)
  })

  it('places right pieces, bounces wrong ones, first placement wins, bonus when complete', () => {
    const s = fresh(['a', 'b'])
    const puzzle = s.puzzles[0]!
    const [pa] = s.hands.a!
    expect(place(s, 'a', pa!, (puzzle.pieces[pa!]! + 1) % puzzle.pieces.length, 2000)).toBe('wrong')
    expect(privateView(s, 'build', 'a').bounce?.piece).toBe(pa)
    expect(place(s, 'b', pa!, puzzle.pieces[pa!]!, 2000)).toBe('ignored') // not b's piece
    expect(place(s, 'a', pa!, puzzle.pieces[pa!]!, 2000)).toBe('placed')
    expect(place(s, 'a', pa!, puzzle.pieces[pa!]!, 2100)).toBe('ignored')
    for (const [id, hand] of Object.entries(s.hands)) {
      for (const piece of hand) place(s, id, piece, puzzle.pieces[piece]!, 46_000)
    }
    expect(publicView(s, 'build')?.complete).toBe(true)
    const out = scorePuzzle(s, ['a', 'b'], 46_000)
    const team = out.events.filter((e) => e.reason === 'team')
    expect(team).toHaveLength(2)
    expect(team[0]?.points).toBe(500) // half the time left
    const pieces = out.events.filter((e) => e.reason === 'pieces').reduce((n, e) => n + e.points, 0)
    expect(pieces).toBe(puzzle.pieces.length * 100)
    expect(scorePuzzle(s, ['a', 'b'], 47_000).events).toEqual([])
  })

  it('no team bonus when time runs out', () => {
    const s = fresh(['a'])
    const out = scorePuzzle(s, ['a'], 91_000)
    expect(out.events).toEqual([])
  })

  it('the public view never lists who holds which piece', () => {
    const s = fresh(['a', 'b'])
    const pub = JSON.stringify(publicView(s, 'build'))
    expect(pub).not.toContain('hand')
    expect(pub).not.toContain('pieces"')
    expect(JSON.stringify(privateView(s, 'build', 'a'))).not.toContain(JSON.stringify(s.hands.b))
  })
})
