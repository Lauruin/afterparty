import { type BetsView, betsView, openTable, placeBet } from '@afterparty/engine'
import { describe, expect, it } from 'vitest'
import { shownPrompt } from './PhoneBets.tsx'

const view = (): BetsView => {
  const t = openTable([
    { id: 'a', points: 1000 },
    { id: 'b', points: 400 },
  ])
  placeBet(t, 'b', 25)
  return betsView(t, 1, 'pop-quiz')
}

describe('shownPrompt', () => {
  it('shows the server prompt until the player taps', () => {
    expect(shownPrompt(view(), 'a', false).kind).toBe('open')
    expect(shownPrompt(view(), 'a', true)).toEqual({
      kind: 'waiting',
      folded: false,
      tier: null,
      stake: 0,
    })
  })
  it('keeps decided and absent players as they are', () => {
    expect(shownPrompt(view(), 'b', true)).toEqual({
      kind: 'waiting',
      folded: false,
      tier: 25,
      stake: 100,
    })
    expect(shownPrompt(view(), 'late', true)).toEqual({ kind: 'out' })
  })
})
