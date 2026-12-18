import { join } from 'node:path'
import { createRng } from '@afterparty/engine'
import { loadPack } from '@afterparty/pack-schema'
import { describe, expect, it } from 'vitest'
import {
  allPicked,
  createState,
  pick,
  privateView,
  publicView,
  scoreTask,
  startTask,
} from './logic.ts'

const pack = loadPack(join(import.meta.dirname, '../../../content/examples/bike-gears/pack'))
const items = pack.items.filter((i) => i.type === 'spotError')

function fresh() {
  const s = createState(items, pack, createRng(5))
  startTask(s, 0, 1000, 25_000)
  return s
}

describe('spot-the-mistake logic', () => {
  it('marks the target (altered text) and 3 to 4 decoys (original text)', () => {
    const s = fresh()
    const task = s.tasks[0]!
    const item = items[0]
    if (item?.type !== 'spotError') throw new Error('fixture')
    expect(task.marks.length).toBe(1 + Math.min(4, item.decoyBlockIds.length))
    expect(task.marks[task.target]?.text).toBe(item.altered)
    expect(task.marks.map((m) => m.letter)).toEqual(
      ['A', 'B', 'C', 'D', 'E'].slice(0, task.marks.length),
    )
  })

  it('speed scoring for the right pick; wrong and duplicate picks', () => {
    const s = fresh()
    const task = s.tasks[0]!
    expect(pick(s, 'a', task.target, 1000)).toBe(true)
    expect(pick(s, 'a', 0, 1100)).toBe(false)
    expect(pick(s, 'b', (task.target + 1) % task.marks.length, 2000)).toBe(true)
    expect(pick(s, 'c', 9, 2000)).toBe(false)
    expect(allPicked(s, ['a', 'b'])).toBe(true)
    const out = scoreTask(s, ['a', 'b', 'c'], 26_000)
    expect(out.events).toEqual([
      { playerId: 'a', points: 1000, reason: 'correct', itemId: task.itemId },
    ])
    expect(s.results?.counts[task.target]).toBe(1)
  })

  it('does not reveal which mark is altered before the reveal (secret test)', () => {
    const s = fresh()
    const task = s.tasks[0]!
    pick(s, 'a', task.target, 1500)
    const pub = JSON.stringify(publicView(s, 'look'))
    expect(pub).not.toContain('target')
    expect(pub).not.toContain(task.original)
    expect(pub).not.toContain(task.explanation)
    expect(JSON.stringify(privateView(s, 'look', 'b'))).toContain('"mark":null')
    scoreTask(s, ['a'], 5000)
    expect(publicView(s, 'reveal')?.reveal?.target).toBe(task.target)
  })

  it('applies shield and double privately (T6.2)', () => {
    const s = createState(items, pack, createRng(5), { a: 'double', b: 'shield' })
    s.streak.b = 2
    startTask(s, 0, 1000, 25_000)
    const task = s.tasks[0]!
    pick(s, 'a', task.target, 1000)
    pick(s, 'b', (task.target + 1) % task.marks.length, 1000)
    const out = scoreTask(s, ['a', 'b'], 2000)
    expect(out.events[0]?.points).toBe(2000)
    expect(s.streak.b).toBe(2)
    expect(privateView(s, 'reveal', 'b').result?.powerUp).toBe('shield')
    expect(privateView(s, 'look', 'a').powerUp).toEqual({ id: 'double', used: true })
    const pub = JSON.stringify(publicView(s, 'reveal'))
    for (const word of ['double', 'shield', 'powerUp']) expect(pub).not.toContain(word)
  })
})
