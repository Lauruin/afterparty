import { describe, expect, it } from 'vitest'
import type { SessionSetup } from './messages.ts'
import { type FakeRoom, fakeRoom, pack, runner } from './round-runner-fixture.ts'

/** Round-runner flow of live adaptation (T6.4, D71): recap card and item swap. */

const setup = (settings = {}): SessionSetup => ({
  kind: 'manual',
  manualRounds: [{ modeId: 'pop-quiz' }, { modeId: 'pop-quiz' }],
  settings: { powerUps: false, showMap: false, allIn: false, bets: false, ...settings },
})
const view = (room: FakeRoom) => JSON.parse(room.state.modeView)

/** Everyone answers the first question wrong, then the round is skipped to its results. */
function failFirstQuestion(room: FakeRoom, rt: ReturnType<typeof runner>) {
  rt.onBegin()
  rt.onNext()
  room.advance(3000)
  const item = pack.items.find((i) => i.id === view(room).question.itemId)
  if (item?.type !== 'mcq') throw new Error('expected an mcq first')
  for (const id of ['a', 'b'])
    rt.onModeMessage(id, 'answer', { choice: (item.correctIndex + 1) % 4 })
  rt.onSkipRound()
  return item
}

describe('round runner live adaptation (T6.4)', () => {
  it('shows a recap for the weak concept and extends the results phase', () => {
    const room = fakeRoom(setup())
    const rt = runner(room)
    const item = failFirstQuestion(room, rt)
    expect(room.state.phase).toBe('round-results')
    const recap = view(room).recap
    const concepts = pack.pack.concepts.filter((c) => item.conceptIds.includes(c.id))
    const weak = concepts.filter((c) => c.importance >= 2)
    if (weak.length === 0) throw new Error('fixture: first question needs an important concept')
    expect(weak.map((c) => c.id)).toContain(recap.conceptId)
    expect(recap.explanation).toBeTruthy()
    room.advance(8000) // the plain results time
    expect(room.state.phase).toBe('round-results')
    room.advance(5000)
    expect(room.state.phase).toBe('round-intro')
  })

  it('does not adapt when the setting is off', () => {
    const room = fakeRoom(setup({ adapt: false }))
    const rt = runner(room)
    failFirstQuestion(room, rt)
    expect(view(room).recap).toBeUndefined()
    room.advance(8000)
    expect(room.state.phase).toBe('round-intro')
  })

  it('shows no recap when the answers were right', () => {
    const room = fakeRoom(setup())
    const rt = runner(room)
    rt.onBegin()
    rt.onNext()
    room.advance(3000)
    rt.onSkipRound()
    expect(view(room).recap).toBeUndefined()
  })
})
