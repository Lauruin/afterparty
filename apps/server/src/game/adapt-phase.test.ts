import type { AnswerLogEntry, DirectedRound, DirectorMode } from '@afterparty/engine'
import type { Concept, Item } from '@afterparty/pack-schema'
import { describe, expect, it } from 'vitest'
import { adaptAfterRound, recapExtraMs } from './adapt-phase.ts'

const concept = (id: string, importance: 1 | 2 | 3): Concept => ({
  id,
  name: `Name ${id}`,
  summary: `About ${id}`,
  importance,
  slides: [3],
})
const item = (id: string, conceptId: string): Item =>
  ({ id, type: 'mcq', conceptIds: [conceptId], difficulty: 2, slideRefs: [1] }) as unknown as Item
const round = (itemIds: string[]): DirectedRound => ({
  modeId: 'pop-quiz',
  itemIds,
  estimatedSeconds: 60,
  reason: { key: 'k', params: {} },
  teams: false,
  slot: 'main',
})
const wrong = (itemId: string): AnswerLogEntry => ({
  roundIndex: 0,
  modeId: 'pop-quiz',
  itemId,
  playerId: 'p',
  answer: 0,
  correct: false,
  elapsedMs: 1,
  points: 0,
  at: 0,
})
const modes = [{ id: 'pop-quiz', itemTypes: ['mcq'] }] as unknown as DirectorMode[]
const base = {
  rounds: [round(['a1']), round(['b1'])],
  roundIndex: 0,
  log: [wrong('a1')],
  concepts: [concept('c-01', 3), concept('c-02', 2)],
  items: [item('a1', 'c-01'), item('b1', 'c-02'), item('a2', 'c-01')],
  modes,
  recapped: new Set<string>(),
}

describe('adaptAfterRound', () => {
  it('recaps the weak concept and swaps an unused item into the next round', () => {
    const o = adaptAfterRound(base)
    expect(o.recap).toEqual({
      conceptId: 'c-01',
      name: 'Name c-01',
      explanation: 'About c-01',
      slide: 3,
    })
    expect(o.rounds[1]?.itemIds).toEqual(['a2'])
    expect(o.swapEvent).toContain('b1')
    expect(o.swapEvent).toContain('a2')
  })

  it('still recaps when no later round can take an item', () => {
    const o = adaptAfterRound({ ...base, items: base.items.filter((i) => i.id !== 'a2') })
    expect(o.recap?.conceptId).toBe('c-01')
    expect(o.rounds).toEqual(base.rounds)
    expect(o.swapEvent).toBeNull()
  })

  it('does nothing without a weak concept or for a recapped one', () => {
    expect(adaptAfterRound({ ...base, log: [] }).recap).toBeNull()
    const o = adaptAfterRound({ ...base, recapped: new Set(['c-01']) })
    expect(o.recap).toBeNull()
    expect(o.rounds).toEqual(base.rounds)
  })
})

describe('recapExtraMs', () => {
  it('scales with the time scale', () => {
    expect(recapExtraMs(1)).toBe(5000)
    expect(recapExtraMs(1.5)).toBe(7500)
    expect(recapExtraMs(0)).toBe(0)
  })
})
