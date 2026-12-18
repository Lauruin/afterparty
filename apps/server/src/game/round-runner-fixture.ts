import { loadPack } from '@afterparty/pack-schema'
import { directorModes, implementedModeIds, serverModeById } from '@afterparty/registry/server'
import { EXAMPLE_PACK_DIR, silentLog } from '../test-helpers.ts'
import type { SessionSetup } from './messages.ts'
import type { RoomHandle } from './mode-runtime.ts'
import { createRoundRunner, type RoundRunnerOptions } from './round-runner.ts'
import { GameState, type Phase, PlayerState } from './state.ts'

/** Shared fixture for the round-runner tests: the example pack, a fake room, a runner. */
export const pack = loadPack(EXAMPLE_PACK_DIR)

/** RoomHandle with a fake clock and manual timers. */
export function fakeRoom(
  setup: SessionSetup = { kind: 'manual', manualRounds: [{ modeId: 'pop-quiz' }] },
) {
  let now = 1_000_000
  const timers: { at: number; fn: () => void; id: number }[] = []
  let nextId = 1
  const privates: { playerId: string; data: unknown }[] = []
  const toasts: string[] = []
  const hostMessages: { type: string; data: unknown }[] = []
  const state = new GameState({ code: 'TEST', packSlug: pack.slug })
  for (const id of ['a', 'b']) {
    state.players.set(id, new PlayerState({ id, name: id.toUpperCase(), connected: true }))
  }
  const handle: RoomHandle = {
    state,
    code: 'TEST',
    pack,
    setup,
    seed: 42,
    now: () => now,
    setPhase: (p: Phase) => {
      state.phase = p
    },
    setTimeout: (fn, ms) => {
      const t = { at: now + ms, fn, id: nextId++ }
      timers.push(t)
      return () => {
        const i = timers.indexOf(t)
        if (i >= 0) timers.splice(i, 1)
      }
    },
    sendPrivate: (playerId, data) => privates.push({ playerId, data }),
    sendHost: (type, data) => hostMessages.push({ type, data }),
    toast: (key) => toasts.push(key),
  }
  /** Advance the fake clock, firing due timers in order. */
  function advance(ms: number) {
    const end = now + ms
    for (;;) {
      timers.sort((x, y) => x.at - y.at || x.id - y.id)
      const t = timers[0]
      if (!t || t.at > end) break
      timers.shift()
      now = t.at
      t.fn()
    }
    now = end
  }
  return { handle, state, advance, privates, toasts, hostMessages }
}

export type FakeRoom = ReturnType<typeof fakeRoom>

export function runner(room: FakeRoom, extra: Partial<RoundRunnerOptions> = {}) {
  return createRoundRunner(room.handle, {
    modes: serverModeById,
    directorModes,
    implementedModes: implementedModeIds,
    log: silentLog,
    sessionsDir: null,
    ...extra,
  })
}
