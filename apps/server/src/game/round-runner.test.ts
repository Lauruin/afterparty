import { implementedModeIds } from '@afterparty/registry/server'
import { describe, expect, it } from 'vitest'
import type { SessionSetup } from './messages.ts'
import { fakeRoom, pack, runner } from './round-runner-fixture.ts'
import { PlayerState } from './state.ts'

describe('round runner', () => {
  it('plays intro → pop-quiz → results → final, scoring answers', () => {
    const room = fakeRoom()
    const rt = runner(room)
    room.state.phase = 'planning'
    rt.onBegin()
    expect(room.state.phase).toBe('round-intro')
    expect(room.state.roundCount).toBe(1)
    const intro = JSON.parse(room.state.modeView)
    expect(intro.modeId).toBe('pop-quiz')
    room.advance(5000)
    expect(room.state.phase).toBe('round')
    expect(room.state.modePhase).toBe('question')
    room.advance(3000)
    expect(room.state.modePhase).toBe('answer')
    const view = JSON.parse(room.state.modeView)
    const item = pack.items.find((i) => i.id === view.question.itemId)
    if (item?.type !== 'mcq') throw new Error('expected an mcq first')
    rt.onModeMessage('a', 'answer', { choice: item.correctIndex })
    rt.onModeMessage('b', 'answer', { choice: (item.correctIndex + 1) % 4 })
    // both answered → ends early, reveal
    expect(room.state.modePhase).toBe('reveal')
    expect(room.state.players.get('a')?.score).toBe(1000)
    expect(room.state.players.get('b')?.score).toBe(0)
    expect(JSON.parse(room.state.modeView).reveal.correctIndex).toBe(item.correctIndex)
    const lastA = room.privates.filter((p) => p.playerId === 'a').at(-1)?.data as {
      result: { correct: boolean }
    }
    expect(lastA.result.correct).toBe(true)
    // run the rest of the round with nobody answering
    for (let i = 0; i < 2000 && (room.state.phase as string) === 'round'; i++) room.advance(1000)
    expect(room.state.phase).toBe('round-results')
    const results = JSON.parse(room.state.modeView)
    expect(results.deltas.a).toBe(1000)
    room.advance(8000 + 5000) // results + the recap extension (T6.4): the time-outs were wrong
    expect(room.state.phase).toBe('final')
  })

  it('host:next skips phases, pause freezes timers, play again resets', () => {
    const room = fakeRoom()
    const rt = runner(room)
    rt.onBegin()
    rt.onNext()
    expect(room.state.phase).toBe('round')
    rt.onPause(0)
    room.advance(60_000)
    expect(room.state.modePhase).toBe('question')
    expect(room.state.phaseEndsAt).toBe(0)
    rt.onResume(0)
    expect(room.state.phaseEndsAt).toBeGreaterThan(0)
    rt.onNext()
    expect(room.state.modePhase).toBe('answer')
    rt.onSkipRound()
    expect(room.state.phase).toBe('round-results')
    rt.onNext()
    expect(room.state.phase).toBe('final')
    room.state.players.get('a')!.score = 500
    rt.onHostMessage({ type: 'playAgain' })
    expect(room.state.phase).toBe('lobby')
    expect(room.state.players.get('a')?.score).toBe(0)
  })

  it('returns to the lobby with a toast when nothing can be planned', () => {
    const room = fakeRoom({ kind: 'manual', manualRounds: [{ modeId: 'no-such-mode' }] })
    const rt = runner(room)
    rt.onBegin()
    expect(room.state.phase).toBe('lobby')
    expect(room.toasts).toContain('runtime.noRounds')
  })

  it('plans an auto session with the implemented modes', () => {
    const room = fakeRoom({ kind: 'auto', durationMin: 12 })
    const rt = runner(room)
    rt.onBegin()
    expect(room.state.roundCount).toBeGreaterThan(0)
    const planView = JSON.parse(room.state.planView) as { modeId: string }[]
    for (const r of planView) expect(implementedModeIds.has(r.modeId)).toBe(true)
  })
})

describe('round runner map phase (T6.1)', () => {
  const twoRounds: SessionSetup = {
    kind: 'manual',
    manualRounds: [{ modeId: 'pop-quiz' }, { modeId: 'pop-quiz' }],
  }

  /** Plays the current round with host actions: intro → round → results (→ map). */
  function finishRound(room: ReturnType<typeof fakeRoom>, rt: ReturnType<typeof runner>) {
    const trail: string[] = [room.state.phase]
    for (const act of [() => rt.onNext(), () => rt.onSkipRound(), () => rt.onNext()]) {
      act()
      trail.push(room.state.phase)
    }
    return trail
  }

  it('shows the map between rounds but never after the last one', () => {
    const room = fakeRoom(twoRounds)
    const rt = runner(room)
    rt.onBegin()
    const first = finishRound(room, rt)
    expect(first).toEqual(['round-intro', 'round', 'round-results', 'map'])
    rt.onNext() // map → intro of round 2
    expect(room.state.phase).toBe('round-intro')
    expect(finishRound(room, rt)).toEqual(['round-intro', 'round', 'round-results', 'final'])
  })

  it('publishes where the figures walk and lasts 5 s (scaled by timeScale)', () => {
    const room = fakeRoom({ ...twoRounds, settings: { timeScale: 2 } })
    const rt = runner(room)
    rt.onBegin()
    finishRound(room, rt)
    expect(room.state.phase).toBe('map')
    expect(JSON.parse(room.state.modeView)).toEqual({
      fromIndex: 0,
      toIndex: 1,
      modeId: 'pop-quiz',
      walkMs: 4000,
    })
    expect(room.state.roundIndex).toBe(0)
    room.advance(9999)
    expect(room.state.phase).toBe('map')
    room.advance(1)
    expect(room.state.phase).toBe('round-intro')
    expect(room.state.roundIndex).toBe(1)
  })

  it('host next and skip leave the map early; pause freezes it', () => {
    const room = fakeRoom(twoRounds)
    const rt = runner(room)
    rt.onBegin()
    finishRound(room, rt)
    rt.onPause(0)
    room.advance(60_000)
    expect(room.state.phase).toBe('map')
    rt.onResume(0)
    rt.onNext()
    expect(room.state.phase).toBe('round-intro')
    rt.onSkipRound() // skip the intro -> past the last round
    expect(room.state.phase).toBe('final')
    rt.onHostMessage({ type: 'playAgain' })
    rt.onBegin()
    finishRound(room, rt)
    rt.onSkipRound()
    expect(room.state.phase).toBe('round-intro')
  })

  it('is skipped when the session turns it off', () => {
    const room = fakeRoom({ ...twoRounds, settings: { showMap: false } })
    const rt = runner(room)
    rt.onBegin()
    expect(finishRound(room, rt)).toEqual(['round-intro', 'round', 'round-results', 'round-intro'])
  })
})

describe('round runner report (D51)', () => {
  it('sends a report with summary and feedback after the session', () => {
    const room = fakeRoom()
    const rt = runner(room)
    room.state.phase = 'planning'
    rt.onBegin()
    // Nobody answers: every phase runs out.
    for (let i = 0; i < 200 && (room.state.phase as string) !== 'final'; i++) room.advance(5000)
    expect(room.state.phase).toBe('final')
    rt.onFeedback('a', 'more time please', 4)
    const reports = room.hostMessages.filter((m) => m.type === 'report')
    const last = reports.at(-1)?.data as {
      summary: { noAnswer: number; rounds: unknown[] }
      feedback: { name: string; text: string; rating: number }[]
      events: { text: string }[]
      analysis: { heatmap: { rows: unknown[] }; misconceptions: unknown[]; followUps: unknown[] }
    }
    expect(last.analysis.misconceptions).toEqual([])
    // No answers count as not correct, so every concept of the round is weak.
    expect(last.analysis.followUps.length).toBeGreaterThan(0)
    expect(Array.isArray(last.analysis.heatmap.rows)).toBe(true)
    expect(last.summary.rounds).toHaveLength(1)
    expect(last.summary.noAnswer).toBeGreaterThan(0)
    expect(last.feedback).toEqual([
      expect.objectContaining({ name: 'A', text: 'more time please', rating: 4 }),
    ])
    expect(last.events.some((e) => e.text === 'session finished')).toBe(true)
  })

  it('ignores feedback before the end', () => {
    const room = fakeRoom()
    const rt = runner(room)
    room.state.phase = 'planning'
    rt.onBegin()
    rt.onFeedback('a', 'too early', null)
    expect(room.hostMessages.filter((m) => m.type === 'report')).toHaveLength(0)
  })
})

describe('round runner moderation (T4.1)', () => {
  it('lists written lies for the remote and hides them on request', () => {
    const room = fakeRoom({ kind: 'manual', manualRounds: [{ modeId: 'fake-out' }] })
    for (const id of ['c', 'd']) {
      room.state.players.set(id, new PlayerState({ id, name: id.toUpperCase(), connected: true }))
    }
    const rt = runner(room)
    room.state.phase = 'planning'
    rt.onBegin()
    room.advance(5000) // intro → write
    expect(room.state.modePhase).toBe('write')
    rt.onModeMessage('a', 'write', { text: 'a very rude lie' })
    const queue = () =>
      room.hostMessages.filter((m) => m.type === 'moderation').at(-1)?.data as {
        modeId: string
        entries: { id: string; text: string; hidden: boolean }[]
      }
    expect(queue().modeId).toBe('fake-out')
    expect(queue().entries).toEqual([
      expect.objectContaining({ id: 'a', text: 'a very rude lie', hidden: false }),
    ])
    rt.onHostMessage({ type: 'hide', entryId: 'a' })
    expect(queue().entries[0]?.hidden).toBe(true)
    // In `choose` the hidden lie is not on anyone's list.
    for (const id of ['b', 'c', 'd']) rt.onModeMessage(id, 'write', { text: `lie of ${id}` })
    rt.onModeMessage('a', 'write', { text: 'a very rude lie' })
    room.advance(100)
    if (room.state.modePhase === 'write') room.advance(60_000)
    expect(room.state.modePhase).toBe('choose')
    expect(room.state.modeView).not.toContain('a very rude lie')
    expect(queue().entries).toEqual([])
  })
})

describe('round runner coins and shop (T6.2)', () => {
  const twoRounds: SessionSetup = {
    kind: 'manual',
    manualRounds: [{ modeId: 'pop-quiz' }, { modeId: 'pop-quiz' }],
  }

  /** Intro → round; `a` answers the first question right, `b` wrong, then the host skips on. */
  function scoreAndSkip(room: ReturnType<typeof fakeRoom>, rt: ReturnType<typeof runner>) {
    rt.onNext()
    if (room.state.modePhase === 'wager') rt.onNext()
    room.advance(3000)
    const view = JSON.parse(room.state.modeView)
    const item = pack.items.find((i) => i.id === view.question.itemId)
    if (item?.type !== 'mcq') throw new Error('expected an mcq first')
    rt.onModeMessage('a', 'answer', { choice: item.correctIndex })
    rt.onModeMessage('b', 'answer', { choice: (item.correctIndex + 1) % 4 }) // scores the item
    rt.onSkipRound()
    return item
  }

  type ShopMsg = {
    kind: string
    coins: number
    choice: string | null
    offers: { id: string; blocked: string | null }[]
  }
  const lastShop = (room: ReturnType<typeof fakeRoom>, id: string) =>
    room.privates.filter((p) => p.playerId === id && (p.data as ShopMsg).kind === 'shop').at(-1)
      ?.data as ShopMsg | undefined

  it('earns floor(points / 100) coins and opens the shop for the next round', () => {
    const room = fakeRoom(twoRounds)
    const rt = runner(room)
    rt.onBegin()
    scoreAndSkip(room, rt)
    expect(room.state.phase).toBe('round-results')
    expect(room.state.players.get('a')?.coins).toBe(10)
    expect(room.state.players.get('b')?.coins).toBe(0)
    room.advance(8000)
    expect(room.state.phase).toBe('shop')
    expect(JSON.parse(room.state.modeView)).toEqual({
      fromIndex: 0,
      toIndex: 1,
      modeId: 'pop-quiz',
      walkMs: 4000,
      ready: 1, // b cannot afford anything
      total: 2,
    })
    const offer = lastShop(room, 'a')
    expect(offer?.coins).toBe(10)
    expect(offer?.offers.map((o) => [o.id, o.blocked])).toEqual([
      ['fifty-fifty', 'tooExpensive'],
      ['shield', null],
      ['double', 'tooExpensive'],
    ])
    rt.onShop('a', 'double') // too expensive: refused
    expect(room.state.players.get('a')?.coins).toBe(10)
    rt.onShop('a', 'shield') // everyone ready → ends early
    expect(room.state.players.get('a')?.coins).toBe(0)
    expect(room.state.phase).toBe('round-intro')
    expect(room.state.modeView).not.toContain('shield')
  })

  it('lasts 20 s x timeScale and ignores purchases outside the shop', () => {
    const room = fakeRoom({ ...twoRounds, settings: { timeScale: 1.5 } })
    const rt = runner(room)
    rt.onBegin()
    rt.onShop('a', 'shield')
    scoreAndSkip(room, rt)
    room.advance(8000)
    expect(room.state.phase).toBe('shop')
    room.advance(29_999)
    expect(room.state.phase).toBe('shop')
    room.advance(1)
    expect(room.state.phase).toBe('round-intro')
  })

  it('runs the plain map when power-ups are off or nobody can afford anything', () => {
    const off = fakeRoom({ ...twoRounds, settings: { powerUps: false } })
    const rt = runner(off)
    rt.onBegin()
    scoreAndSkip(off, rt)
    off.advance(8000)
    expect(off.state.phase).toBe('map')
    expect(off.state.players.get('a')?.coins).toBe(10)

    const poor = fakeRoom(twoRounds)
    const rt2 = runner(poor)
    rt2.onBegin()
    rt2.onNext()
    rt2.onSkipRound()
    poor.advance(8000)
    expect(poor.state.phase).toBe('map')
  })

  it('applies the bought power-up in the next round only (double)', () => {
    const room = fakeRoom(twoRounds)
    const rt = runner(room)
    rt.onBegin()
    scoreAndSkip(room, rt)
    const a = room.state.players.get('a')
    if (a) a.coins = 25
    room.advance(8000)
    rt.onShop('b', null)
    rt.onShop('a', 'double')
    expect(room.state.phase).toBe('round-intro')
    expect(a?.coins).toBe(5)
    const before = a?.score ?? 0
    // The last round of two is the all-in round: skip the wager (1× for everyone).
    rt.onNext()
    expect(room.state.modePhase).toBe('wager')
    rt.onNext()
    room.advance(3000)
    const view = JSON.parse(room.state.modeView)
    const item = pack.items.find((i) => i.id === view.question.itemId)
    if (item?.type !== 'mcq') throw new Error('expected an mcq first')
    rt.onModeMessage('a', 'answer', { choice: item.correctIndex })
    rt.onModeMessage('b', 'answer', { choice: item.correctIndex })
    expect(room.state.modePhase).toBe('reveal')
    expect((a?.score ?? 0) - before).toBe(2000)
    expect(room.state.players.get('b')?.score).toBe(1000)
  })

  it('never puts fifty-fifty into synced state (secret test)', () => {
    const room = fakeRoom(twoRounds)
    const rt = runner(room)
    rt.onBegin()
    scoreAndSkip(room, rt)
    const a = room.state.players.get('a')
    if (a) a.coins = 40
    room.advance(8000)
    rt.onShop('a', 'fifty-fifty')
    rt.onShop('b', null)
    const synced: string[] = []
    const snap = () => synced.push(JSON.stringify(room.state.toJSON()))
    snap()
    rt.onNext() // intro → wager
    snap()
    rt.onNext() // wager → question
    snap()
    room.advance(3000) // → answer
    snap()
    const removedOf = (id: string) =>
      (room.privates.filter((p) => p.playerId === id).at(-1)?.data as { removed?: number[] })
        ?.removed
    expect(removedOf('a')).toHaveLength(2)
    expect(removedOf('b')).toEqual([])
    for (let i = 0; i < 400 && (room.state.phase as string) === 'round'; i++) {
      room.advance(1000)
      snap()
    }
    for (const json of synced) {
      expect(json).not.toContain('fifty')
      expect(json).not.toContain('removed')
      expect(json).not.toContain('powerUp')
    }
  })

  it('refunds power-ups of a round skipped at its intro; play again resets coins', () => {
    const room = fakeRoom(twoRounds)
    const rt = runner(room)
    rt.onBegin()
    scoreAndSkip(room, rt)
    room.advance(8000)
    rt.onShop('a', 'shield')
    expect(room.state.players.get('a')?.coins).toBe(0)
    expect(room.state.phase).toBe('round-intro')
    rt.onSkipRound()
    expect(room.state.players.get('a')?.coins).toBe(10)
    expect(room.state.phase).toBe('final')
    rt.onHostMessage({ type: 'playAgain' })
    expect(room.state.players.get('a')?.coins).toBe(0)
  })

  it('resends the shop to a player who comes back and ends when the rest are ready', () => {
    const room = fakeRoom(twoRounds)
    const rt = runner(room)
    rt.onBegin()
    scoreAndSkip(room, rt)
    const b = room.state.players.get('b')
    if (b) b.coins = 30
    room.advance(8000)
    expect(room.state.phase).toBe('shop')
    rt.onShop('a', null)
    const sent = room.privates.length
    rt.onPlayerJoin('b', true)
    expect(room.privates.length).toBe(sent + 1)
    expect(lastShop(room, 'b')?.coins).toBe(30)
    if (b) b.connected = false
    rt.onPlayerLeave('b', false)
    expect(room.state.phase).toBe('round-intro')
  })
})

describe('round runner all-in (T6.3)', () => {
  it('wagers in the final pop-quiz round and reports calibration', () => {
    const room = fakeRoom({
      kind: 'manual',
      manualRounds: [{ modeId: 'pop-quiz' }, { modeId: 'pop-quiz' }],
      settings: { powerUps: false, showMap: false },
    })
    const rt = runner(room)
    rt.onBegin()
    rt.onNext() // round 1: no wager
    expect(room.state.modePhase).toBe('question')
    rt.onSkipRound()
    room.advance(8000)
    expect(room.state.phase).toBe('round-intro')
    rt.onNext()
    expect(room.state.modePhase).toBe('wager')
    rt.onModeMessage('a', 'confidence', { level: 3 })
    expect(JSON.parse(room.state.modeView).allIn.counts).toEqual([0, 0, 1])
    expect(room.state.modeView).not.toContain('"a"')
    rt.onModeMessage('b', 'confidence', { level: 2 })
    expect(room.state.modePhase).toBe('question') // everyone picked
    room.advance(3000)
    const view = JSON.parse(room.state.modeView)
    const item = pack.items.find((i) => i.id === view.question.itemId)
    if (item?.type !== 'mcq') throw new Error('expected an mcq first')
    rt.onModeMessage('a', 'answer', { choice: item.correctIndex })
    rt.onModeMessage('b', 'answer', { choice: (item.correctIndex + 1) % 4 })
    expect(room.state.players.get('a')?.score).toBe(3000)
    expect(room.state.players.get('b')?.score).toBe(0) // -500, floored at 0
    for (let i = 0; i < 2000 && (room.state.phase as string) !== 'final'; i++) room.advance(1000)
    const report = room.hostMessages.filter((m) => m.type === 'report').at(-1)?.data as {
      calibration: { answers: number; avgConfidence: number; accuracy: number } | null
    }
    expect(report.calibration?.answers).toBeGreaterThan(2)
    expect(report.calibration?.accuracy).toBeGreaterThan(0)
  })

  it('is off with the setting and in a one-round session', () => {
    const off = fakeRoom({
      kind: 'manual',
      manualRounds: [{ modeId: 'pop-quiz' }, { modeId: 'pop-quiz' }],
      settings: { allIn: false, powerUps: false, showMap: false },
    })
    const rt = runner(off)
    rt.onBegin()
    rt.onNext()
    rt.onSkipRound()
    off.advance(8000)
    rt.onNext()
    expect(off.state.modePhase).toBe('question')
    const one = fakeRoom()
    const rt2 = runner(one)
    rt2.onBegin()
    rt2.onNext()
    expect(one.state.modePhase).toBe('question')
  })
})
