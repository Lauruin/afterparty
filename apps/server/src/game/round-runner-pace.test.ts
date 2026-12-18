import { MIN_RESCALED_MS, scoreCorrect } from '@afterparty/engine'
import { describe, expect, it } from 'vitest'
import type { SessionSetup } from './messages.ts'
import { type FakeRoom, fakeRoom, pack, runner } from './round-runner-fixture.ts'

/** Live speed control (T7.16, D92): `host:pace` moves the running timer and later phases. */

const twoRounds: SessionSetup = {
  kind: 'manual',
  manualRounds: [{ modeId: 'pop-quiz' }, { modeId: 'pop-quiz' }],
}

/** Intro and question are fixed; returns the length of the first answer phase. */
function toFirstAnswer(room: FakeRoom): number {
  room.advance(5000)
  expect(room.state.modePhase).toBe('question')
  room.advance(3000)
  expect(room.state.modePhase).toBe('answer')
  return room.state.phaseEndsAt - room.handle.now()
}

function lastReport(room: FakeRoom) {
  return room.hostMessages.filter((m) => m.type === 'report').at(-1)?.data as {
    pace: { start: number; current: number; changes: { from: number; to: number; phase: string }[] }
    events: { text: string }[]
  }
}

describe('round runner pace (T7.16)', () => {
  it('starts at the Studio time scale and mirrors the pace into the state', () => {
    const room = fakeRoom({ ...twoRounds, settings: { timeScale: 1.5 } })
    runner(room)
    expect(room.state.pace).toBe(1.5)
  })

  it('rescales the running answer phase and the per-item limit used for speed points', () => {
    const room = fakeRoom()
    const rt = runner(room)
    rt.onBegin()
    const length = toFirstAnswer(room)
    room.advance(10_000)
    const left = length - 10_000
    rt.onPace(2)
    expect(room.state.pace).toBe(2)
    expect(room.state.phaseEndsAt - room.handle.now()).toBe(left * 2)
    // The old deadline passes: still answering.
    room.advance(left + 1000)
    expect(room.state.modePhase).toBe('answer')
    const view = JSON.parse(room.state.modeView)
    const item = pack.items.find((i) => i.id === view.question.itemId)
    if (item?.type !== 'mcq') throw new Error('expected an mcq first')
    rt.onModeMessage('a', 'answer', { choice: item.correctIndex })
    rt.onModeMessage('b', 'answer', { choice: (item.correctIndex + 1) % 4 })
    expect(room.state.modePhase).toBe('reveal')
    // Speed points use the moved limit (length + left), not the original one.
    const elapsed = 10_000 + left + 1000
    expect(room.state.players.get('a')?.score).toBe(
      scoreCorrect({ elapsedMs: elapsed, limitMs: length + left, streak: 1 }),
    )
  })

  it('keeps fixed-length phases and uses the new pace for the next items', () => {
    const room = fakeRoom()
    const rt = runner(room)
    rt.onBegin()
    room.advance(5000)
    expect(room.state.modePhase).toBe('question')
    const questionEnds = room.state.phaseEndsAt
    rt.onPace(2) // question has a fixed reading time
    expect(room.state.phaseEndsAt).toBe(questionEnds)
    room.advance(3000)
    expect(room.state.modePhase).toBe('answer')
    const length = room.state.phaseEndsAt - room.handle.now()
    rt.onPace(1)
    expect(room.state.phaseEndsAt - room.handle.now()).toBe(length / 2)
  })

  it('never ends a phase at once, also after repeated changes', () => {
    const room = fakeRoom()
    const rt = runner(room)
    rt.onBegin()
    const length = toFirstAnswer(room)
    room.advance(length - 600) // nearly expired
    rt.onPace(0.75)
    expect(room.state.phaseEndsAt - room.handle.now()).toBe(600)
    rt.onPace(2)
    rt.onPace(1.5)
    rt.onPace(0.75)
    expect(room.state.modePhase).toBe('answer')
    expect(room.state.phaseEndsAt - room.handle.now()).toBeGreaterThan(0)
    expect(room.state.phaseEndsAt - room.handle.now()).toBeGreaterThanOrEqual(600)
    room.advance(1)
    expect(room.state.modePhase).toBe('answer')
  })

  it('shortening leaves at least the minimum', () => {
    const room = fakeRoom({ ...twoRounds, settings: { timeScale: 2 } })
    const rt = runner(room)
    rt.onBegin()
    const length = toFirstAnswer(room)
    room.advance(length - 1500)
    rt.onPace(0.75)
    expect(room.state.phaseEndsAt - room.handle.now()).toBe(MIN_RESCALED_MS)
  })

  it('works while paused: the frozen time is rescaled and runs after resume', () => {
    const room = fakeRoom()
    const rt = runner(room)
    rt.onBegin()
    const length = toFirstAnswer(room)
    room.advance(4000)
    rt.onPause(0)
    room.advance(60_000)
    rt.onPace(1.5)
    expect(room.state.phaseEndsAt).toBe(0)
    expect(room.state.pace).toBe(1.5)
    rt.onResume(0)
    expect(room.state.phaseEndsAt - room.handle.now()).toBe(Math.round((length - 4000) * 1.5))
  })

  it('rescales paced steps outside the mode (map) but not the fixed intro', () => {
    const room = fakeRoom({ ...twoRounds, settings: { powerUps: false } })
    const rt = runner(room)
    rt.onBegin()
    const introEnds = room.state.phaseEndsAt
    rt.onPace(2)
    expect(room.state.phaseEndsAt).toBe(introEnds)
    rt.onNext() // intro → round
    rt.onSkipRound() // → results
    rt.onNext() // → map, 5 s × 2
    expect(room.state.phase).toBe('map')
    expect(room.state.phaseEndsAt - room.handle.now()).toBe(10_000)
    room.advance(4000)
    rt.onPace(1) // 6 s left at 2x → 3 s at 1x
    expect(room.state.phaseEndsAt - room.handle.now()).toBe(3000)
    room.advance(2999)
    expect(room.state.phase).toBe('map')
    room.advance(1)
    expect(room.state.phase).toBe('round-intro')
  })

  it('a paused paced step is rescaled and keeps following the pace after resume', () => {
    const room = fakeRoom({ ...twoRounds, settings: { powerUps: false } })
    const rt = runner(room)
    rt.onBegin()
    rt.onNext()
    rt.onSkipRound()
    rt.onNext() // → map, 5 s at 1x
    room.advance(1000)
    rt.onPause(0)
    rt.onPace(2) // 4 s frozen → 8 s
    expect(room.state.phaseEndsAt).toBe(0)
    room.advance(30_000)
    rt.onResume(0)
    expect(room.state.phaseEndsAt - room.handle.now()).toBe(8000)
    rt.onPace(1) // still a paced step after resume: 8 s → 4 s
    expect(room.state.phaseEndsAt - room.handle.now()).toBe(4000)
  })

  it('logs every change in the report and the event log; ignores changes after the end', () => {
    const room = fakeRoom()
    const rt = runner(room)
    rt.onPace(1.25) // lobby: becomes the starting pace
    rt.onBegin()
    toFirstAnswer(room)
    rt.onPace(2)
    rt.onPace(2) // no change, not logged
    rt.onSkipRound()
    rt.onNext()
    expect(room.state.phase).toBe('final')
    rt.onPace(0.75)
    expect(room.state.pace).toBe(2)
    const report = lastReport(room)
    expect(report.pace.start).toBe(1.25)
    expect(report.pace.current).toBe(2)
    expect(report.pace.changes).toMatchObject([{ from: 1.25, to: 2, phase: 'round/answer' }])
    expect(report.events.map((e) => e.text)).toContain('host: pace x1.25 -> x2 (round/answer)')
  })
})
