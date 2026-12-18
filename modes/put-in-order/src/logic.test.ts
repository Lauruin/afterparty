import { join } from 'node:path'
import { createRng } from '@afterparty/engine'
import { loadPack } from '@afterparty/pack-schema'
import { describe, expect, it } from 'vitest'
import {
  allSubmitted,
  createState,
  openOrder,
  orderFraction,
  privateView,
  publicView,
  scoreTask,
  setOrder,
  startTask,
} from './logic.ts'

const pack = loadPack(join(import.meta.dirname, '../../../content/examples/bike-gears/pack'))
const items = pack.items.filter((i) => i.type === 'ordering')

function fresh() {
  const s = createState(items, createRng(3))
  startTask(s, 0)
  openOrder(s, 1000, 35_000)
  return s
}
const correctOrder = (rank: number[]) => rank.map((_, pos) => rank.indexOf(pos))

describe('put-in-order logic', () => {
  it('shuffles the cards (never already sorted)', () => {
    for (let seed = 1; seed < 20; seed++) {
      const s = createState(items, createRng(seed))
      const rank = s.tasks[0]!.rank
      expect(rank.every((r, i) => r === i)).toBe(false)
    }
  })

  it('scores by the longest correct subsequence', () => {
    const s = fresh()
    const task = s.tasks[0]!
    const right = correctOrder(task.rank)
    expect(orderFraction(task, right)).toBe(1)
    const swapped = [...right]
    ;[swapped[0], swapped[1]] = [swapped[1]!, swapped[0]!]
    expect(orderFraction(task, swapped)).toBeCloseTo((right.length - 1) / right.length)
    setOrder(s, 'a', right, true, 1000)
    setOrder(s, 'b', swapped, true, 1000)
    setOrder(s, 'c', right.slice(0, 2), false, 1000) // incomplete at the end of time
    scoreTask(s, ['a', 'b', 'c', 'd'], 40_000)
    expect(s.results?.a?.points).toBe(1200)
    expect(s.results?.b?.perfect).toBe(false)
    expect(s.results?.c?.fraction).toBeCloseTo(2 / right.length)
    expect(s.results?.d?.points).toBe(0)
  })

  it('rejects invalid orders and changes after submit', () => {
    const s = fresh()
    const n = s.tasks[0]!.cards.length
    expect(setOrder(s, 'a', [0, 0], false, 1100)).toBe(false)
    expect(setOrder(s, 'a', [n], false, 1100)).toBe(false)
    expect(setOrder(s, 'a', [0], true, 1100)).toBe(false) // incomplete submit
    expect(setOrder(s, 'a', [0], false, 1100)).toBe(true)
    const all = Array.from({ length: n }, (_, i) => i)
    expect(setOrder(s, 'a', all, true, 1200)).toBe(true)
    expect(setOrder(s, 'a', [1], false, 1300)).toBe(false)
    expect(allSubmitted(s, ['a'])).toBe(true)
  })

  it('never reveals the correct order before the reveal (secret test)', () => {
    const s = fresh()
    const task = s.tasks[0]!
    for (const phase of ['read', 'order']) {
      const pub = JSON.stringify(publicView(s, phase))
      expect(pub).not.toContain('rank')
      expect(pub).not.toContain(task.explanation)
      expect(JSON.stringify(privateView(s, phase, 'a'))).not.toContain('rank')
    }
    scoreTask(s, ['a'], 5000)
    expect(publicView(s, 'reveal')?.reveal?.rank).toEqual(task.rank)
  })
})
