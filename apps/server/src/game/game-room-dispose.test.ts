// Own file (own Vitest worker, own matchMaker) because the timers here are very short.
import { randomUUID } from 'node:crypto'
import { loadPack, type PackRuntime } from '@afterparty/pack-schema'
import { matchMaker } from '@colyseus/core'
import { ColyseusTestServer } from '@colyseus/testing'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { type RunningServer, startServer } from '../server.ts'
import { EXAMPLE_PACK_DIR, silentLog, sleep, testConfig, waitFor } from '../test-helpers.ts'
import type { GameRoom } from './game-room.ts'
import type { RoomHandle } from './mode-runtime.ts'
import { createStubRuntime } from './mode-runtime.ts'
import { createSession } from './sessions.ts'

let server: RunningServer
let colyseus: ColyseusTestServer
let pack: PackRuntime
const handles = new Map<string, RoomHandle>()

beforeAll(async () => {
  pack = loadPack(EXAMPLE_PACK_DIR)
  server = await startServer(testConfig(), {
    log: silentLog,
    handleSignals: false,
    room: {
      inactivityMs: 400,
      inactivityCheckMs: 50,
      endedDisposeMs: 100,
      createRuntime: (handle) => {
        handles.set(handle.code, handle)
        return createStubRuntime(handle)
      },
    },
  })
  colyseus = new ColyseusTestServer(server.gameServer)
})

afterAll(async () => {
  await colyseus.cleanup()
  await server.shutdown()
})

const exists = (code: string) => matchMaker.getLocalRoomById(code) !== undefined

describe('room disposal', () => {
  it('does not dispose an empty room right away (the host has not joined yet)', async () => {
    const { code } = await createSession(server.tickets, pack, { kind: 'auto' })
    await sleep(200)
    expect(exists(code)).toBe(true)
  })

  it('disposes after the inactivity timeout; messages keep it alive', async () => {
    const { code } = await createSession(server.tickets, pack, { kind: 'auto' })
    const room = colyseus.getRoomById<GameRoom>(code)
    const client = await colyseus.connectTo(room, {
      role: 'player',
      name: 'Rae',
      playerToken: randomUUID(),
    })
    for (let i = 0; i < 6; i++) {
      client.send('ping', { t: i })
      await sleep(150)
    }
    expect(exists(code)).toBe(true)
    await waitFor(() => !exists(code), 3000, 'inactivity disposal')
  })

  it('disposes shortly after the phase becomes "ended"', async () => {
    const { code } = await createSession(server.tickets, pack, { kind: 'auto' })
    const handle = handles.get(code)
    if (!handle) throw new Error('runtime handle missing')
    handle.setPhase('ended')
    expect(handle.state.phase).toBe('ended')
    await waitFor(() => !exists(code), 1000, 'ended disposal')
  })
})
