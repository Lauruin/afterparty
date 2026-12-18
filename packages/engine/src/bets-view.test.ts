import { describe, expect, it } from 'vitest'
import { openTable, placeBet, startCall } from './bets.ts'
import { betPrompt, betsView, botBetChoice, parseBetsView } from './bets-view.ts'
import { createRng } from './rng.ts'

const table = () =>
  openTable([
    { id: 'a', points: 1000 },
    { id: 'b', points: 3 },
    { id: 'c', points: 400 },
  ])

describe('betsView / parseBetsView', () => {
  it('shows every seat with its stake, the pot and the top tier', () => {
    const t = table()
    placeBet(t, 'a', 25)
    placeBet(t, 'b', 'fold')
    const v = betsView(t, 2, 'pop-quiz')
    expect(v).toMatchObject({ kind: 'bets', roundIndex: 2, modeId: 'pop-quiz', step: 'open' })
    expect(v.pot).toBe(250)
    expect(v.high).toBe(25)
    expect(v.seats[0]).toEqual({
      id: 'a',
      points: 1000,
      tier: 25,
      stake: 250,
      folded: false,
      acted: true,
    })
  })

  it('round-trips through JSON and rejects other views', () => {
    const v = betsView(table(), 0, 'fake-out')
    expect(parseBetsView(JSON.parse(JSON.stringify(v)))).toEqual(v)
    expect(parseBetsView(null)).toBeNull()
    expect(parseBetsView({ kind: 'shop' })).toBeNull()
    expect(parseBetsView({ ...v, step: 'river' })).toBeNull()
    expect(parseBetsView({ ...v, seats: 'x' })).toBeNull()
  })

  it('cleans bad seat fields', () => {
    const v = parseBetsView({
      kind: 'bets',
      step: 'call',
      modeId: 'x',
      roundIndex: -1,
      pot: 1.5,
      high: 33,
      seats: [{ id: 'a', points: -4, tier: 7, stake: 'x', folded: 1 }, { nope: true }, null],
    })
    expect(v).toEqual({
      kind: 'bets',
      roundIndex: 0,
      modeId: 'x',
      step: 'call',
      pot: 0,
      high: null,
      seats: [{ id: 'a', points: 0, tier: null, stake: 0, folded: false, acted: false }],
    })
  })
})

describe('betPrompt', () => {
  it('open step: the tiers worth something, with their stake', () => {
    const v = betsView(table(), 0, 'x')
    expect(betPrompt(v, 'a')).toEqual({
      kind: 'open',
      options: [
        { tier: 10, stake: 100 },
        { tier: 25, stake: 250 },
        { tier: 50, stake: 500 },
        { tier: 100, stake: 1000 },
      ],
    })
    expect(betPrompt(v, 'b')).toEqual({
      kind: 'open',
      options: [
        { tier: 50, stake: 1 },
        { tier: 100, stake: 3 },
      ],
    })
    expect(betPrompt(v, 'late')).toEqual({ kind: 'out' })
  })

  it('call step: what calling costs; waiting once decided', () => {
    const t = table()
    placeBet(t, 'a', 10)
    placeBet(t, 'c', 50)
    placeBet(t, 'b', 'fold')
    startCall(t)
    const v = betsView(t, 0, 'x')
    expect(betPrompt(v, 'a')).toEqual({
      kind: 'call',
      tier: 50,
      total: 500,
      extra: 400,
      stake: 100,
    })
    expect(betPrompt(v, 'c')).toEqual({ kind: 'waiting', folded: false, tier: 50, stake: 200 })
    expect(betPrompt(v, 'b')).toEqual({ kind: 'waiting', folded: true, tier: null, stake: 0 })
  })
})

describe('botBetChoice', () => {
  it('picks fold or an offered tier, call or fold, nothing when waiting', () => {
    const rng = createRng(1)
    const seen = new Set<unknown>()
    const open = { kind: 'open' as const, options: [{ tier: 50 as const, stake: 1 }] }
    for (let i = 0; i < 50; i++) seen.add(botBetChoice(rng, open))
    expect([...seen].sort()).toEqual([50, 'fold'])
    const call = { kind: 'call' as const, tier: 50 as const, total: 5, extra: 4, stake: 1 }
    const calls = new Set(Array.from({ length: 50 }, () => botBetChoice(rng, call)))
    expect([...calls].sort()).toEqual(['call', 'fold'])
    expect(botBetChoice(rng, { kind: 'out' })).toBeNull()
    expect(botBetChoice(rng, { kind: 'waiting', folded: true, tier: null, stake: 0 })).toBeNull()
  })
})
