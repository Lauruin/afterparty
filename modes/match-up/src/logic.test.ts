import { join } from 'node:path'
import { createRng } from '@afterparty/engine'
import { loadPack } from '@afterparty/pack-schema'
import { describe, expect, it } from 'vitest'
import {
  allSubmitted,
  correctCount,
  createState,
  type MatchState,
  privateView,
  publicView,
  scoreTask,
  setPairs,
  startTask,
} from './logic.ts'

const pack = loadPack(join(import.meta.dirname, '../../../content/examples/bike-gears/pack'))
const items = pack.items.filter((i) => i.type === 'matching')

function fresh(seed = 1): MatchState {
  const s = createState(items, createRng(seed))
  startTask(s, 0, 1000, 35_000)
  return s
}

describe('match-up logic', () => {
  it('shuffles the right column, never solved, and keeps a valid solution', () => {
    for (let seed = 1; seed < 30; seed++) {
      const s = fresh(seed)
      const task = s.tasks[0]!
      expect(task.solution.some((r, i) => r !== i)).toBe(true)
      const item = items[0]
      if (item?.type !== 'matching') throw new Error('fixture')
      task.solution.forEach((r, i) => {
        expect(task.rights[r]).toBe(item.pairs[i]?.right)
      })
    }
  })

  it('validates mappings: length, range and unique right items', () => {
    const s = fresh()
    const n = s.tasks[0]!.lefts.length
    expect(setPairs(s, 'a', [0], false, 1100)).toBe(false)
    expect(setPairs(s, 'a', Array(n).fill(0), false, 1100)).toBe(false)
    expect(setPairs(s, 'a', Array(n).fill(null), false, 1100)).toBe(true)
    expect(setPairs(s, 'a', [n + 3, ...Array(n - 1).fill(null)], false, 1100)).toBe(false)
  })

  it('partial credit by correct pairs; perfect gets a speed bonus; submit locks', () => {
    const s = fresh()
    const task = s.tasks[0]!
    const n = task.lefts.length
    expect(setPairs(s, 'a', task.solution, true, 1000)).toBe(true)
    expect(setPairs(s, 'a', Array(n).fill(null), false, 1200)).toBe(false)
    const half = task.solution.map((r, i) => (i < 2 ? r : null))
    setPairs(s, 'b', half, false, 1500)
    expect(allSubmitted(s, ['a', 'b'])).toBe(false)
    const out = scoreTask(s, ['a', 'b', 'c'], 36_000)
    const pts = Object.fromEntries(out.events.map((e) => [e.playerId, e.points]))
    expect(pts.a).toBe(1200)
    expect(pts.b).toBe(Math.round((1000 * 2) / n / 10) * 10)
    expect(pts.c).toBeUndefined()
    expect(out.log.find((l) => l.playerId === 'c')?.elapsedMs).toBeNull()
    expect(correctCount(task, half)).toBe(2)
    expect(privateView(s, 'reveal', 'b').result).toMatchObject({ correct: 2, total: n })
  })

  it('secret test: no solution before reveal', () => {
    const s = fresh()
    setPairs(s, 'a', s.tasks[0]!.solution, false, 1100)
    const v = JSON.stringify(publicView(s, 'match'))
    expect(v).not.toContain('solution')
    expect(JSON.parse(v).reveal).toBeNull()
    scoreTask(s, ['a'], 2000)
    expect(publicView(s, 'reveal')?.reveal?.solution).toEqual(s.tasks[0]!.solution)
  })
})
