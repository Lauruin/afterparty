import { join } from 'node:path'
import { loadPack } from '@afterparty/pack-schema'
import { describe, expect, it } from 'vitest'
import {
  allLocked,
  createState,
  histogram,
  logTask,
  place,
  privateView,
  publicView,
  startTask,
} from './logic.ts'

const pack = loadPack(join(import.meta.dirname, '../../../content/examples/bike-gears/pack'))
const items = pack.items.filter((i) => i.type === 'opinion')

describe('where-do-you-stand logic', () => {
  it('places, edits until locked, ends early when everyone locked', () => {
    const s = createState(items)
    startTask(s, 0, 1000, 20_000)
    expect(place(s, 'a', 30, false, 1100)).toBe(true)
    expect(place(s, 'a', 70, true, 1200)).toBe(true)
    expect(place(s, 'a', 10, false, 1300)).toBe(false)
    expect(place(s, 'b', 101, false, 1300)).toBe(false)
    expect(privateView(s, 'place', 'a')).toEqual({ index: 0, value: 70, locked: true })
    expect(allLocked(s, ['a', 'b'])).toBe(false)
    place(s, 'b', 0, true, 1400)
    expect(allLocked(s, ['a', 'b'])).toBe(true)
    const log = logTask(s, ['a', 'b', 'c'], 2000)
    expect(log.map((l) => l.answer)).toEqual([70, 0, null])
    expect(log.every((l) => l.correct === null && l.points === 0)).toBe(true)
  })

  it('histogram buckets and average', () => {
    const h = histogram([0, 5, 50, 100, 99])
    expect(h.buckets).toEqual([2, 0, 0, 0, 0, 1, 0, 0, 0, 2])
    expect(h.average).toBeCloseTo(50.8)
    expect(histogram([]).average).toBeNull()
  })

  it('secret test: the distribution is hidden while placing', () => {
    const s = createState(items)
    startTask(s, 0, 1000, 20_000)
    place(s, 'a', 42, false, 1100)
    const v = publicView(s, 'place')
    expect(v?.show).toBeNull()
    expect(JSON.stringify(v)).not.toContain('42')
    expect(publicView(s, 'show')?.show?.average).toBe(42)
  })
})
