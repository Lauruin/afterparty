import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SessionSetup } from './messages.ts'
import { type FakeRoom, fakeRoom, pack, runner } from './round-runner-fixture.ts'

/** Round-runner flow of High Stakes bets (T6.7, D69, D76). */

const plain = { powerUps: false, showMap: false, allIn: false }
const setup = (secondMode = 'pop-quiz', settings = {}): SessionSetup => ({
  kind: 'manual',
  manualRounds: [{ modeId: 'pop-quiz' }, { modeId: secondMode }],
  settings: { ...plain, ...settings },
})

const score = (room: FakeRoom, id: string) => room.state.players.get(id)?.score ?? -1
const view = (room: FakeRoom) => JSON.parse(room.state.modeView)

/** Skips round 1 (nobody has points yet, so no bets), gives scores, runs to round 2's intro end. */
function toSecondRound(room: FakeRoom, rt: ReturnType<typeof runner>, a = 1000, b = 400) {
  rt.onBegin()
  rt.onNext() // round 1 intro → round: no bets without points
  expect(room.state.phase).toBe('round')
  const pa = room.state.players.get('a')
  const pb = room.state.players.get('b')
  if (pa) pa.score = a
  if (pb) pb.score = b
  rt.onSkipRound()
  room.advance(8000)
  expect(room.state.phase).toBe('round-intro')
  rt.onNext()
}

/** In a pop-quiz round: `right` answers the first question correctly, everyone else wrong. */
function answerFirst(room: FakeRoom, rt: ReturnType<typeof runner>, right: string[]) {
  room.advance(3000)
  const item = pack.items.find((i) => i.id === view(room).question.itemId)
  if (item?.type !== 'mcq') throw new Error('expected an mcq first')
  for (const id of ['a', 'b'])
    rt.onModeMessage(id, 'answer', {
      choice: right.includes(id) ? item.correctIndex : (item.correctIndex + 1) % 4,
    })
}

describe('round runner High Stakes bets (T6.7)', () => {
  it('open → call → lock → round → the best round score wins the pot', () => {
    const room = fakeRoom(setup())
    const rt = runner(room)
    toSecondRound(room, rt)
    expect(room.state.phase).toBe('bets')
    expect(room.state.modePhase).toBe('open')
    expect(view(room)).toMatchObject({ kind: 'bets', roundIndex: 1, pot: 0, high: null })
    expect(view(room).seats.map((s: { id: string }) => s.id)).toEqual(['a', 'b'])
    rt.onBet('a', 50)
    rt.onBet('a', 100) // final: refused
    rt.onBet('b', 'call') // not in the open step
    expect(view(room).pot).toBe(0) // table updates are coalesced (D78)
    room.advance(250)
    expect(view(room)).toMatchObject({ pot: 500, high: 50 })
    rt.onBet('b', 10) // everyone acted → call step (b is below 50 %)
    expect(room.state.modePhase).toBe('call')
    expect(view(room).seats[1]).toMatchObject({ id: 'b', stake: 40, acted: false })
    expect(score(room, 'a')).toBe(1000) // nothing taken before the lock
    rt.onBet('b', 'call')
    expect(room.state.phase).toBe('round')
    expect(score(room, 'a')).toBe(500)
    expect(score(room, 'b')).toBe(200)
    answerFirst(room, rt, ['a'])
    expect(score(room, 'a')).toBe(1500)
    rt.onSkipRound()
    expect(room.state.phase).toBe('round-results')
    const results = view(room)
    expect(results.deltas.a).toBe(1000) // round points only, the pot is separate
    expect(results.pot).toEqual({ a: { stake: 500, payout: 700 }, b: { stake: 200, payout: 0 } })
    expect(score(room, 'a')).toBe(2200)
    expect(score(room, 'b')).toBe(200)
  })

  it('no answer folds; a lone bet comes back after the round', () => {
    const room = fakeRoom(setup())
    const rt = runner(room)
    toSecondRound(room, rt)
    rt.onBet('a', 25)
    room.advance(9_999)
    expect(room.state.phase).toBe('bets')
    room.advance(1) // b never answered: folds; nobody has to call
    expect(room.state.phase).toBe('round')
    expect(score(room, 'a')).toBe(750)
    rt.onSkipRound()
    expect(view(room).pot).toEqual({ a: { stake: 250, payout: 250 } })
    expect(score(room, 'a')).toBe(1000)
  })

  it('an unanswered call folds and loses the open bet', () => {
    const room = fakeRoom(setup('pop-quiz', { timeScale: 2 }))
    const rt = runner(room)
    toSecondRound(room, rt)
    rt.onBet('a', 100)
    rt.onBet('b', 10)
    expect(room.state.modePhase).toBe('call')
    room.advance(15_999) // 8 s × 2
    expect(room.state.modePhase).toBe('call')
    room.advance(1)
    expect(room.state.phase).toBe('round')
    expect(score(room, 'b')).toBe(360)
    answerFirst(room, rt, ['b']) // b scores best but folded
    rt.onSkipRound()
    expect(view(room).pot).toEqual({
      a: { stake: 1000, payout: 1040 },
      b: { stake: 40, payout: 0 },
    })
  })

  it('host next ends a step, skip drops the round without taking stakes, pause blocks bets', () => {
    const room = fakeRoom(setup())
    const rt = runner(room)
    toSecondRound(room, rt)
    rt.onBet('a', 50)
    rt.onNext() // open step ends: b folds, nobody to call → round
    expect(room.state.phase).toBe('round')
    expect(score(room, 'a')).toBe(500)

    const skip = fakeRoom(setup())
    const rt2 = runner(skip)
    toSecondRound(skip, rt2)
    rt2.onPause(0)
    rt2.onBet('a', 50) // ignored while paused
    skip.advance(60_000)
    expect(skip.state.phase).toBe('bets')
    expect(view(skip).pot).toBe(0)
    rt2.onResume(0)
    rt2.onBet('a', 50)
    rt2.onSkipRound()
    expect(skip.state.phase).toBe('final')
    expect(score(skip, 'a')).toBe(1000)
  })

  it('ends a step early when the players still connected have decided', () => {
    const room = fakeRoom(setup())
    const rt = runner(room)
    toSecondRound(room, rt)
    const b = room.state.players.get('b')
    if (b) b.connected = false
    rt.onPlayerLeave('b', false)
    expect(room.state.phase).toBe('bets')
    rt.onBet('a', 10)
    expect(room.state.phase).toBe('round')
  })

  it('a step that ended during a pause ends on resume (D78)', () => {
    const room = fakeRoom(setup())
    const rt = runner(room)
    toSecondRound(room, rt)
    rt.onBet('a', 10)
    rt.onPause(0)
    const b = room.state.players.get('b')
    if (b) b.connected = false
    rt.onPlayerLeave('b', false)
    expect(room.state.phase).toBe('bets')
    rt.onResume(0)
    expect(room.state.phase).toBe('round')
  })

  it('a player kicked before the lock leaves the pot: no points from nowhere (D78)', () => {
    const room = fakeRoom(setup())
    const rt = runner(room)
    toSecondRound(room, rt)
    rt.onBet('a', 10) // 100
    room.state.players.delete('a') // what GameRoom.kick does before onPlayerLeave
    rt.onPlayerLeave('a', true)
    expect(room.state.phase).toBe('bets')
    expect(view(room)).toMatchObject({ pot: 0 })
    expect(view(room).seats.map((s: { id: string }) => s.id)).toEqual(['b'])
    rt.onBet('b', 10) // 40; alone at the table
    expect(room.state.phase).toBe('round')
    expect(score(room, 'b')).toBe(360)
    rt.onSkipRound()
    expect(view(room).pot).toEqual({ b: { stake: 40, payout: 40 } })
    expect(score(room, 'b')).toBe(400)
  })

  it('kicking the top bettor in the call step frees the others from calling (D78)', () => {
    const room = fakeRoom(setup())
    const rt = runner(room)
    toSecondRound(room, rt)
    rt.onBet('a', 100)
    rt.onBet('b', 10)
    expect(room.state.modePhase).toBe('call')
    room.state.players.delete('a')
    rt.onPlayerLeave('a', true)
    expect(room.state.phase).toBe('round') // b has nobody left to call
    expect(score(room, 'b')).toBe(360)
  })

  it('the pot goes by unclamped round points, not by scores floored at 0 (D78)', () => {
    const room = fakeRoom(setup('pop-quiz', { allIn: true }))
    const rt = runner(room)
    toSecondRound(room, rt, 2000, 200)
    rt.onBet('a', 50) // 1000
    rt.onBet('b', 50) // 100
    expect(room.state.phase).toBe('round')
    expect(room.state.modePhase).toBe('wager')
    for (const id of ['a', 'b']) rt.onModeMessage(id, 'confidence', { level: 3 })
    answerFirst(room, rt, []) // both wrong at 3×: −1000 each
    expect(score(room, 'a')).toBe(0)
    expect(score(room, 'b')).toBe(0) // clamped: only −100 counted in deltas
    rt.onSkipRound()
    const results = view(room)
    expect(results.deltas).toMatchObject({ a: -1000, b: -100 })
    // Same answers = a tie on the shared layer; a's own uncalled 900 comes back.
    expect(results.pot).toEqual({
      a: { stake: 1000, payout: 1000 },
      b: { stake: 100, payout: 100 },
    })
  })

  it('skips the bets when off, in coop rounds or when fewer than 2 have points', () => {
    for (const [mode, settings, b] of [
      ['pop-quiz', { bets: false }, 400],
      ['boss-battle', {}, 400],
      ['pop-quiz', {}, 0],
    ] as const) {
      const room = fakeRoom(setup(mode, settings))
      const rt = runner(room)
      toSecondRound(room, rt, 1000, b)
      expect(room.state.phase).toBe('round')
    }
  })

  describe('session JSON', () => {
    let dir = ''
    afterEach(() => {
      if (dir) rmSync(dir, { recursive: true, force: true })
    })

    it('logs every round with bets: seats, side pots and payouts', async () => {
      dir = mkdtempSync(join(tmpdir(), 'ap-bets-'))
      const room = fakeRoom(setup())
      const rt = runner(room, { sessionsDir: dir })
      toSecondRound(room, rt)
      rt.onBet('a', 10)
      rt.onBet('b', 100)
      rt.onBet('a', 'fold')
      rt.onSkipRound() // round → results
      room.advance(8000) // → final, writes the file
      const file = join(dir, '1970-01-01-TEST.json')
      const result = await vi.waitFor(() => JSON.parse(readFileSync(file, 'utf8')))
      expect(result.bets).toEqual([
        {
          roundIndex: 1,
          modeId: 'pop-quiz',
          seats: [
            { playerId: 'a', points: 1000, tier: 10, stake: 100, folded: true },
            { playerId: 'b', points: 400, tier: 100, stake: 400, folded: false },
          ],
          pots: [{ amount: 500, eligible: ['b'], winners: ['b'] }],
          payouts: { b: 500 },
        },
      ])
    })
  })
})
