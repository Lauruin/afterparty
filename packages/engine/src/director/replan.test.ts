import type { Item } from '@afterparty/pack-schema'
import { describe, expect, it } from 'vitest'
import { adaptRounds } from './replan.ts'
import type { DirectedRound } from './types.ts'

const item = (id: string, type: string, conceptId: string, difficulty: 1 | 2 | 3): Item =>
  ({ id, type, conceptIds: [conceptId], difficulty, slideRefs: [1] }) as unknown as Item

const modes = [
  { id: 'pop-quiz', itemTypes: ['mcq', 'truefalse'] },
  { id: 'label-it', itemTypes: ['label'] },
] as never

const round = (modeId: string, itemIds: string[]): DirectedRound => ({
  modeId,
  itemIds,
  estimatedSeconds: 60,
  reason: { key: 'k', params: {} },
  teams: false,
  slot: 'main',
})

const items = [
  item('m1', 'mcq', 'c-01', 1),
  item('m2', 'mcq', 'c-02', 2),
  item('m3', 'mcq', 'c-02', 3),
  item('m4', 'mcq', 'c-03', 2),
  item('m5', 'mcq', 'c-01', 3),
  item('m6', 'mcq', 'c-01', 2),
  item('l1', 'label', 'c-01', 1),
]

describe('adaptRounds', () => {
  const rounds = [
    round('pop-quiz', ['m1']),
    round('pop-quiz', ['m2', 'm3']),
    round('pop-quiz', ['m4']),
  ]

  it('swaps one item of the next round, keeping count and order, never reusing', () => {
    const r = adaptRounds({ rounds, playedThrough: 0, conceptId: 'c-01', items, modes })
    expect(r.swap).toMatchObject({
      roundIndex: 1,
      addedId: 'm5',
      removedId: 'm3',
      conceptId: 'c-01',
    })
    expect(r.swap?.reason.key).toBe('director.adapt.swap')
    expect(r.rounds[1]?.itemIds).toEqual(['m2', 'm5'])
    expect(r.rounds[0]).toBe(rounds[0])
    const all = r.rounds.flatMap((x) => x.itemIds)
    expect(new Set(all).size).toBe(all.length)
    expect(rounds[1]?.itemIds).toEqual(['m2', 'm3']) // input untouched
  })

  it('never touches played rounds', () => {
    const r = adaptRounds({ rounds, playedThrough: 2, conceptId: 'c-01', items, modes })
    expect(r.swap).toBeNull()
    expect(r.rounds).toEqual(rounds)
  })

  it('skips rounds that cannot consume an item of that type', () => {
    const rs = [round('pop-quiz', ['m1']), round('label-it', ['l9']), round('pop-quiz', ['m4'])]
    const r = adaptRounds({
      rounds: rs,
      playedThrough: 0,
      conceptId: 'c-01',
      items: items.filter((i) => i.id !== 'l1'),
      modes,
    })
    expect(r.swap?.roundIndex).toBe(2)
  })

  it('skips a round that already asks about the concept', () => {
    const rs = [round('pop-quiz', ['m2']), round('pop-quiz', ['m5']), round('pop-quiz', ['m4'])]
    const r = adaptRounds({ rounds: rs, playedThrough: 0, conceptId: 'c-01', items, modes })
    expect(r.swap?.roundIndex).toBe(2)
  })

  it('does nothing when every item of the concept is used or none exists', () => {
    const used = [round('pop-quiz', ['m2']), round('pop-quiz', ['m1', 'm5', 'm6', 'm4'])]
    expect(
      adaptRounds({ rounds: used, playedThrough: 0, conceptId: 'c-01', items, modes }).swap,
    ).toBeNull()
    expect(
      adaptRounds({ rounds, playedThrough: 0, conceptId: 'c-77', items, modes }).swap,
    ).toBeNull()
  })
})
