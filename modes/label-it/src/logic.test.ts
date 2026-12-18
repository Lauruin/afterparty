import { join } from 'node:path'
import { createRng } from '@afterparty/engine'
import { loadPack } from '@afterparty/pack-schema'
import { describe, expect, it } from 'vitest'
import {
  allSubmitted,
  assign,
  createState,
  openAssign,
  privateView,
  publicView,
  scoreTask,
  startTask,
  submit,
} from './logic.ts'

const pack = loadPack(join(import.meta.dirname, '../../../content/examples/bike-gears/pack'))
const items = pack.items.filter((i) => i.type === 'label')

function fresh() {
  const s = createState(items, pack, createRng(1))
  startTask(s, 0)
  openAssign(s, 1000, 40_000)
  return s
}

describe('label-it logic', () => {
  it('builds tasks with chips = hidden labels + distractors', () => {
    const s = createState(items, pack, createRng(1))
    const task = s.tasks[0]!
    const item = items[0]
    if (item?.type !== 'label') throw new Error('fixture')
    expect(task.chips).toHaveLength(item.hiddenBlockIds.length + item.distractorLabels.length)
    task.solution.forEach((chip, slot) => {
      expect(task.chips[chip]).toBe(task.slots[slot]?.text)
    })
  })

  it('scores full marks with a speed bonus and partial credit otherwise', () => {
    const s = fresh()
    const task = s.tasks[0]!
    task.solution.forEach((chip, slot) => {
      assign(s, 'a', slot, chip)
    })
    submit(s, 'a', 1000)
    assign(s, 'b', 0, task.solution[0]!)
    const out = scoreTask(s, ['a', 'b', 'c'], 41_000)
    expect(s.results?.a?.points).toBe(1200)
    const n = task.slots.length
    expect(s.results?.b?.points).toBe(Math.round(1000 / n / 10) * 10)
    expect(s.results?.c?.points).toBe(0)
    expect(out.log).toHaveLength(3)
  })

  it('moves a chip when it is placed into another slot; no changes after submit', () => {
    const s = fresh()
    assign(s, 'a', 0, 1)
    assign(s, 'a', 1, 1)
    expect(s.assignments.a?.slots.slice(0, 2)).toEqual([null, 1])
    expect(assign(s, 'a', 99, 1)).toBe(false)
    expect(assign(s, 'a', 0, 99)).toBe(false)
    submit(s, 'a', 2000)
    expect(assign(s, 'a', 0, 0)).toBe(false)
    expect(allSubmitted(s, ['a'])).toBe(true)
    expect(allSubmitted(s, ['a', 'b'])).toBe(false)
  })

  it('never reveals which label goes where before the reveal (secret test)', () => {
    const s = fresh()
    const task = s.tasks[0]!
    assign(s, 'a', 0, task.solution[0]!)
    for (const phase of ['study', 'assign']) {
      const pub = JSON.stringify(publicView(s, phase))
      expect(pub).not.toContain('solution')
      expect(pub).not.toContain(task.explanation)
      expect(pub).not.toContain('"text"')
      expect(JSON.stringify(privateView(s, phase, 'b'))).not.toContain(`${task.solution[0]},`)
    }
    scoreTask(s, ['a'], 5000)
    expect(publicView(s, 'reveal')?.reveal?.solution).toEqual(task.solution)
  })
})
