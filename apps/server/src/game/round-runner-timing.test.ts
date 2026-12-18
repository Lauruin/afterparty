import type { Pace } from '@afterparty/engine'
import { describe, expect, it } from 'vitest'
import type { SessionSetup } from './messages.ts'
import { type FakeRoom, fakeRoom, runner } from './round-runner-fixture.ts'

/**
 * The published `phaseEndsAt` must match when the phase really ends (playtest stuck check):
 * every fork-in-the-road phase, after a High Stakes bets step, at several paces.
 */

const TICK_MS = 10

const setup = (timeScale: Pace): SessionSetup => ({
  kind: 'manual',
  manualRounds: [{ modeId: 'pop-quiz' }, { modeId: 'fork-in-the-road' }],
  settings: { powerUps: false, showMap: false, allIn: false, timeScale },
})

const key = (room: FakeRoom) =>
  `${room.state.roundIndex}/${room.state.phase}/${room.state.modePhase}/${room.state.phaseEndsAt}`

/** Steps the clock until `done`; every change of phase (or timer) must happen at the announced end. */
function walk(room: FakeRoom, done: () => boolean, onPace?: () => void) {
  const seen: string[] = []
  let prev = key(room)
  let ends = room.state.phaseEndsAt
  for (let i = 0; i < 100_000 && !done(); i++) {
    room.advance(TICK_MS)
    const k = key(room)
    if (k === prev) {
      if (ends > 0) expect(room.handle.now()).toBeLessThan(ends + TICK_MS)
      continue
    }
    if (ends > 0) {
      const late = room.handle.now() - ends
      expect(late, `${prev} → ${k}`).toBeGreaterThanOrEqual(0)
      expect(late, `${prev} → ${k}`).toBeLessThan(TICK_MS)
    }
    seen.push(`${room.state.phase}/${room.state.modePhase}`)
    if (room.state.modePhase === 'choose' && onPace) {
      onPace()
      onPace = undefined
    }
    prev = key(room)
    ends = room.state.phaseEndsAt
  }
  return seen
}

describe('round runner phase timing', () => {
  for (const timeScale of [1, 1.5, 0.75] as const) {
    it(`fork-in-the-road after bets ends every phase at phaseEndsAt (pace ${timeScale})`, () => {
      const room = fakeRoom(setup(timeScale))
      const rt = runner(room, { tickMs: TICK_MS })
      rt.onBegin()
      rt.onNext() // round 1 intro → round
      const pa = room.state.players.get('a')
      const pb = room.state.players.get('b')
      if (pa) pa.score = 1000
      if (pb) pb.score = 400
      rt.onSkipRound()
      const seen = walk(
        room,
        () => room.state.phase === 'final',
        timeScale === 1 ? () => rt.onPace(2) : undefined,
      )
      expect(seen).toContain('bets/open')
      expect(seen).toContain('round/approach')
      expect(seen).toContain('round/choose')
      expect(seen).toContain('round/finish')
      expect(room.state.phase).toBe('final')
    })
  }
})
