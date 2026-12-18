// Accounts in the room (T7.15): unlock checks, level badge and XP at session end.
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { loadPack, type PackRuntime } from '@afterparty/pack-schema'
import { xpForSession } from '@afterparty/theme/progress'
import { ColyseusTestServer } from '@colyseus/testing'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { hashPassword, type PasswordHash } from '../accounts/password.ts'
import { type RunningServer, startServer } from '../server.ts'
import { EXAMPLE_PACK_DIR, silentLog, sleep, testConfig, waitFor } from '../test-helpers.ts'
import type { GameRoom } from './game-room.ts'
import { createStubRuntime, type RoomHandle } from './mode-runtime.ts'
import { createSession } from './sessions.ts'

let server: RunningServer
let colyseus: ColyseusTestServer
let pack: PackRuntime
let hash: PasswordHash
const handles = new Map<string, RoomHandle>()

beforeAll(async () => {
  pack = loadPack(EXAMPLE_PACK_DIR)
  hash = await hashPassword('room test password')
  server = await startServer(testConfig(), {
    log: silentLog,
    handleSignals: false,
    room: {
      createRuntime: (handle) => {
        handles.set(handle.code, handle)
        return createStubRuntime(handle)
      },
    },
  })
  colyseus = new ColyseusTestServer(server.gameServer)
})

afterEach(async () => {
  await colyseus.cleanup()
})

afterAll(async () => {
  await server.shutdown()
})

async function newRoom() {
  const { code } = await createSession(server.tickets, pack, { kind: 'auto' })
  const handle = handles.get(code)
  if (!handle) throw new Error('runtime handle missing')
  return { room: colyseus.getRoomById<GameRoom>(code), handle }
}

/** An account straight in the store, logged in; returns its id and token. */
function account(name: string, xp = 0) {
  const store = server.accounts
  const a = store.create({ username: name, key: name.toLowerCase(), password: hash, xp })
  if (!a) throw new Error('name taken')
  return { id: a.id, token: store.createSession(a.id) }
}

function joinRoom(room: GameRoom, name: string, accountToken?: string, playerToken = randomUUID()) {
  return colyseus.connectTo(room, {
    role: 'player',
    name,
    playerToken,
    ...(accountToken ? { accountToken } : {}),
  })
}

const player = (room: GameRoom, name: string) =>
  [...room.state.players.values()].find((p) => p.name === name)

describe('accounts in the room', () => {
  it('shows the level, keeps guests at 0 and lets an unknown login join as a guest', async () => {
    const { room } = await newRoom()
    const a = account('Lvl', 700)
    await joinRoom(room, 'Lvl', a.token)
    await joinRoom(room, 'Guest')
    await joinRoom(room, 'Stale', 'x'.repeat(43))
    await waitFor(() => room.state.players.size === 3)
    expect(player(room, 'Lvl')?.level).toBe(4)
    expect(player(room, 'Guest')?.level).toBe(0)
    expect(player(room, 'Stale')?.level).toBe(0)
    expect(JSON.stringify(room.state.toJSON())).not.toContain(a.token)
  })

  it('checks looks against the account; guests may wear anything known', async () => {
    const { room } = await newRoom()
    const a = account('Looker')
    const acc = await joinRoom(room, 'Looker', a.token)
    const guest = await joinRoom(room, 'Free')
    await waitFor(() => room.state.players.size === 2)
    acc.send('avatar:set', { color: '#0072B2', accessory: 'crown' })
    guest.send('avatar:set', { color: '#0072B2', accessory: 'crown' })
    await waitFor(() => JSON.parse(player(room, 'Free')?.avatar ?? '{}').accessory === 'crown')
    await sleep(50)
    expect(JSON.parse(player(room, 'Looker')?.avatar ?? '{}').accessory).not.toBe('crown')

    acc.send('avatar:set', { color: '#56B4E9', accessory: 'bow' })
    // The random starting look may already be a bow: wait for the account's saved look instead.
    await waitFor(() => server.accounts.get(a.id)?.look?.accessory === 'bow')
    expect(JSON.parse(player(room, 'Looker')?.avatar ?? '{}').accessory).toBe('bow')
    expect(server.accounts.get(a.id)?.look).toEqual({ color: '#56B4E9', accessory: 'bow' })

    // The reroll only rolls unlocked looks for an account.
    for (let i = 0; i < 10; i++) {
      acc.send('avatar:reroll', {})
      await sleep(10)
      const look = JSON.parse(player(room, 'Looker')?.avatar ?? '{}')
      expect(['#E69F00', '#56B4E9', '#009E73']).toContain(look.color)
      expect(['cap', 'glasses', 'party-hat', 'bow']).toContain(look.accessory)
    }
  })

  it('puts on the account look when joining', async () => {
    const { room } = await newRoom()
    const a = account('Dressed', 100_000)
    server.accounts.setLook(a.id, { color: '#0072B2', accessory: 'crown' })
    await joinRoom(room, 'Dressed', a.token)
    await waitFor(() => room.state.players.size === 1)
    expect(JSON.parse(player(room, 'Dressed')?.avatar ?? '{}')).toEqual({
      color: '#0072B2',
      accessory: 'crown',
    })
  })

  it('awards XP to accounts once per finished session and saves it', async () => {
    const { room, handle } = await newRoom()
    const a = account('Winner')
    const b = account('Second', 50)
    await joinRoom(room, 'Winner', a.token)
    await joinRoom(room, 'Second', b.token)
    await joinRoom(room, 'Guesty')
    await waitFor(() => room.state.players.size === 3)
    const set = (name: string, score: number) => {
      const p = player(room, name)
      if (p) p.score = score
    }
    set('Winner', 3000)
    set('Guesty', 2000)
    set('Second', 1000)
    handle.state.roundCount = 4
    handle.setPhase('final')
    const gainA = xpForSession({ rounds: 4, score: 3000, rank: 1, players: 3 })
    const gainB = xpForSession({ rounds: 4, score: 1000, rank: 3, players: 3 })
    expect(server.accounts.get(a.id)?.xp).toBe(gainA)
    expect(server.accounts.get(b.id)?.xp).toBe(50 + gainB)
    expect(server.accounts.get(a.id)?.last).toMatchObject({ xpBefore: 0, gained: gainA })
    expect(player(room, 'Winner')?.level).toBe(2)
    expect(player(room, 'Guesty')?.level).toBe(0)

    // Staying in final (or ended) awards nothing more; play again earns a new award.
    handle.setPhase('final')
    handle.setPhase('ended')
    expect(server.accounts.get(a.id)?.xp).toBe(gainA)
    handle.setPhase('lobby')
    handle.setPhase('final')
    expect(server.accounts.get(a.id)?.xp).toBe(2 * gainA)

    await waitFor(() => {
      try {
        return readFileSync(server.accounts.file, 'utf8').includes(`"xp":${2 * gainA}`)
      } catch {
        return false // not written yet
      }
    })
  })

  it('links the account only for players who were logged in when they joined', async () => {
    const { room, handle } = await newRoom()
    const a = account('Later')
    const token = randomUUID()
    const guest = await joinRoom(room, 'Later', undefined, token)
    await waitFor(() => room.state.players.size === 1)
    // Logging in on the phone in the lobby rejoins with the same player token.
    await guest.leave(true)
    await joinRoom(room, 'Later', a.token, token)
    await waitFor(() => player(room, 'Later')?.level === 1)
    handle.state.roundCount = 2
    handle.setPhase('final')
    expect(server.accounts.get(a.id)?.xp).toBeGreaterThan(0)
  })
})
