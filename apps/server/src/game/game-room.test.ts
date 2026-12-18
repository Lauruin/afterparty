import { randomUUID } from 'node:crypto'
import { loadPack, type PackRuntime } from '@afterparty/pack-schema'
import { matchMaker } from '@colyseus/core'
import { ColyseusTestServer } from '@colyseus/testing'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { type RunningServer, startServer } from '../server.ts'
import { EXAMPLE_PACK_DIR, silentLog, sleep, testConfig, waitFor } from '../test-helpers.ts'
import { AVATAR_ACCESSORIES, AVATAR_COLORS } from './avatar.ts'
import { GameRoom, MAX_CLIENTS, PACE_BURST } from './game-room.ts'
import { createStubRuntime, type ModeRuntimeFactory } from './mode-runtime.ts'
import { ROOM_CODE_RE } from './room-code.ts'
import { createSession, GAME_ROOM } from './sessions.ts'

const RECONNECT_SECONDS = 0.5

/** Records runtime hook calls so tests can check what GameRoom forwards. */
const runtimeCalls: string[] = []
const spyRuntime: ModeRuntimeFactory = (handle) => {
  const stub = createStubRuntime(handle)
  return {
    ...stub,
    onBegin: () => runtimeCalls.push('begin'),
    onNext: () => runtimeCalls.push('next'),
    onPause: (ms) => runtimeCalls.push(`pause:${ms}`),
    onResume: (ms) => runtimeCalls.push(`resume:${ms}`),
    onPace: (pace) => runtimeCalls.push(`pace:${pace}`),
    onModeMessage: (playerId, type) => runtimeCalls.push(`mode:${playerId}:${type}`),
    onPlayerJoin: (id, rejoin) => runtimeCalls.push(`join:${id}:${rejoin}`),
    onPlayerLeave: (id, kicked) => runtimeCalls.push(`leave:${id}:${kicked}`),
  }
}

let server: RunningServer
let colyseus: ColyseusTestServer
let pack: PackRuntime

beforeAll(async () => {
  pack = loadPack(EXAMPLE_PACK_DIR)
  server = await startServer(testConfig({ publicUrl: 'https://quiz.example' }), {
    log: silentLog,
    handleSignals: false,
    room: { reconnectSeconds: RECONNECT_SECONDS, createRuntime: spyRuntime },
  })
  colyseus = new ColyseusTestServer(server.gameServer)
})

beforeEach(() => {
  runtimeCalls.length = 0
})

afterEach(async () => {
  await colyseus.cleanup()
})

afterAll(async () => {
  await server.shutdown()
})

async function newSession() {
  const { code, hostSecret } = await createSession(server.tickets, pack, { kind: 'auto' })
  const room = colyseus.getRoomById<GameRoom>(code)
  return { code, hostSecret, room }
}

function joinPlayer(room: GameRoom, name: string, playerToken: string = randomUUID()) {
  return colyseus.connectTo(room, { role: 'player', name, playerToken })
}

function joinHost(room: GameRoom, hostSecret: string) {
  return colyseus.connectTo(room, { role: 'host', hostSecret })
}

function playerByName(room: GameRoom, name: string) {
  return [...room.state.players.values()].find((p) => p.name === name)
}

describe('GameRoom creation', () => {
  it('uses a 4-letter consonant code as the room id and allows 151 clients', async () => {
    const { code, room, hostSecret } = await newSession()
    expect(code).toMatch(ROOM_CODE_RE)
    expect(room).toBeInstanceOf(GameRoom)
    expect(room.roomId).toBe(code)
    expect(room.state.code).toBe(code)
    expect(room.state.phase).toBe('lobby')
    expect(room.maxClients).toBe(MAX_CLIENTS)
    expect(hostSecret).toMatch(/^[A-Za-z0-9_-]{43}$/)
  })

  it('gives every room a different code', async () => {
    const codes = new Set<string>()
    for (let i = 0; i < 20; i++) codes.add((await newSession()).code)
    expect(codes.size).toBe(20)
  })

  it('refuses rooms created without a session ticket (e.g. /matchmake/create)', async () => {
    await expect(matchMaker.createRoom(GAME_ROOM, {})).rejects.toThrow(/POST \/api\/sessions/)
  })
})

describe('joining', () => {
  it('adds a player with a stable id, sanitised name and avatar', async () => {
    const { room } = await newSession()
    const client = await joinPlayer(room, '  Ana  ')
    await waitFor(() => room.state.players.size === 1)
    const player = [...room.state.players.values()][0]
    expect(player?.name).toBe('Ana')
    expect(player?.connected).toBe(true)
    expect(player?.score).toBe(0)
    expect(player?.team).toBe('')
    expect(player?.id).toMatch(/^p_/)
    const avatar = JSON.parse(player?.avatar ?? '{}')
    expect(AVATAR_COLORS).toContain(avatar.color)
    expect(AVATAR_ACCESSORIES).toContain(avatar.accessory)
    await waitFor(() => client.state.players.size === 1)
    expect(runtimeCalls).toContain(`join:${player?.id}:false`)
  })

  it('appends " 2", " 3" to duplicate names (case-insensitive)', async () => {
    const { room } = await newSession()
    await joinPlayer(room, 'Ana')
    await joinPlayer(room, 'Ana')
    await joinPlayer(room, 'ana')
    await waitFor(() => room.state.players.size === 3)
    const names = [...room.state.players.values()].map((p) => p.name).sort()
    expect(names).toEqual(['Ana', 'Ana 2', 'ana 3'])
  })

  it('rejects empty names and malformed join options', async () => {
    const { room } = await newSession()
    await expect(joinPlayer(room, '   ')).rejects.toThrow(/invalid name/)
    await expect(colyseus.connectTo(room, { role: 'player', name: 'X' })).rejects.toThrow(
      /invalid join options/,
    )
    await expect(colyseus.connectTo(room, { role: 'admin' })).rejects.toThrow(
      /invalid join options/,
    )
    expect(room.state.players.size).toBe(0)
  })

  it('accepts the host with the right secret and rejects a wrong one', async () => {
    const { room, hostSecret } = await newSession()
    await expect(joinHost(room, 'wrong-secret')).rejects.toThrow(/invalid host secret/)
    await expect(joinHost(room, `${hostSecret}x`)).rejects.toThrow(/invalid host secret/)
    // Register right after joinById resolves (as the web app does): the message is sent from
    // onJoin and delivered after the join handshake.
    const info = new Promise((resolve) => {
      void colyseus.sdk
        .joinById(room.roomId, { role: 'host', hostSecret })
        .then((host) => host.onMessage('host', resolve))
    })
    await expect(info).resolves.toEqual({
      type: 'session',
      data: {
        joinUrl: `https://quiz.example/play/${room.roomId}`,
        loopbackOnly: false,
        packTitle: pack.pack.meta.title,
        deckPalette: pack.ingest.deckPalette,
        language: pack.pack.meta.language,
      },
    })
    expect(room.state.players.size).toBe(0)
  })
})

describe('identity and reconnection', () => {
  it('restores the same player when rejoining with the same playerToken', async () => {
    const { room } = await newSession()
    const token = randomUUID()
    const first = await joinPlayer(room, 'Ben', token)
    await waitFor(() => room.state.players.size === 1)
    const before = playerByName(room, 'Ben')
    if (!before) throw new Error('player missing')
    before.score = 420
    const avatar = before.avatar

    await first.leave(true)
    await waitFor(() => before.connected === false, 3000, 'disconnect')

    await joinPlayer(room, 'Someone else', token)
    await waitFor(() => before.connected === true, 3000, 'rejoin')
    expect(room.state.players.size).toBe(1)
    const after = room.state.players.get(before.id)
    expect(after?.name).toBe('Ben')
    expect(after?.score).toBe(420)
    expect(after?.avatar).toBe(avatar)
    expect(runtimeCalls).toContain(`join:${before.id}:true`)
  })

  it('keeps the seat on an unexpected drop and lets the client reconnect', async () => {
    const { room } = await newSession()
    const client = await joinPlayer(room, 'Cleo')
    await waitFor(() => room.state.players.size === 1)
    const player = playerByName(room, 'Cleo')
    if (!player) throw new Error('player missing')
    const token = client.reconnectionToken
    const sessionId = client.sessionId

    client.reconnection.enabled = false
    await client.leave(false)
    await waitFor(() => player.connected === false, 3000, 'drop')
    expect(runtimeCalls).toContain(`leave:${player.id}:false`)

    const again = await colyseus.sdk.reconnect(token)
    expect(again.sessionId).toBe(sessionId)
    await waitFor(() => player.connected === true, 3000, 'reconnect')
    expect(room.state.players.size).toBe(1)
  })

  it('lets the reconnection window expire, after which the token still restores the player', async () => {
    const { room } = await newSession()
    const token = randomUUID()
    const client = await joinPlayer(room, 'Dan', token)
    await waitFor(() => room.state.players.size === 1)
    const player = playerByName(room, 'Dan')
    if (!player) throw new Error('player missing')
    const reconnectionToken = client.reconnectionToken

    client.reconnection.enabled = false
    await client.leave(false)
    await sleep(RECONNECT_SECONDS * 1000 + 300)
    await expect(colyseus.sdk.reconnect(reconnectionToken)).rejects.toThrow()

    await joinPlayer(room, 'Dan', token)
    await waitFor(() => player.connected === true, 3000, 'rejoin')
    expect(room.state.players.size).toBe(1)
  })

  it('closes the older connection when the same token joins twice', async () => {
    const { room } = await newSession()
    const token = randomUUID()
    const first = await joinPlayer(room, 'Eve', token)
    const firstLeft = new Promise<number>((resolve) => first.onLeave(resolve))
    await joinPlayer(room, 'Eve', token)
    await expect(firstLeft).resolves.toBe(4000)
    expect(room.state.players.size).toBe(1)
    expect(playerByName(room, 'Eve')?.connected).toBe(true)
  })
})

describe('host controls', () => {
  it('kicks a player and blocks their token', async () => {
    const { room, hostSecret } = await newSession()
    const host = await joinHost(room, hostSecret)
    const token = randomUUID()
    const victim = await joinPlayer(room, 'Finn', token)
    await waitFor(() => room.state.players.size === 1)
    const id = playerByName(room, 'Finn')?.id
    const kicked = new Promise((resolve) => victim.onMessage('kicked', resolve))
    const left = new Promise<number>((resolve) => victim.onLeave(resolve))

    host.send('host:kick', { playerId: id })
    await expect(kicked).resolves.toEqual({})
    await expect(left).resolves.toBe(4000)
    expect(room.state.players.size).toBe(0)
    expect(runtimeCalls).toContain(`leave:${id}:true`)

    await expect(joinPlayer(room, 'Finn', token)).rejects.toThrow(/kicked/)
    await joinPlayer(room, 'Finn')
    await waitFor(() => room.state.players.size === 1)
  })

  it('kicking a dropped player cancels their reconnection', async () => {
    const { room, hostSecret } = await newSession()
    const host = await joinHost(room, hostSecret)
    const client = await joinPlayer(room, 'Gus')
    await waitFor(() => room.state.players.size === 1)
    const player = playerByName(room, 'Gus')
    if (!player) throw new Error('player missing')
    const reconnectionToken = client.reconnectionToken
    client.reconnection.enabled = false
    await client.leave(false)
    await waitFor(() => player.connected === false, 3000, 'drop')

    host.send('host:kick', { playerId: player.id })
    await waitFor(() => room.state.players.size === 0, 3000, 'kick')
    await expect(colyseus.sdk.reconnect(reconnectionToken)).rejects.toThrow()
  })

  it('lock rejects new players but lets known tokens back in', async () => {
    const { room, hostSecret } = await newSession()
    const host = await joinHost(room, hostSecret)
    const token = randomUUID()
    const known = await joinPlayer(room, 'Hal', token)
    await waitFor(() => room.state.players.size === 1)

    host.send('host:lock', { locked: true })
    await waitFor(() => room.state.locked, 3000, 'lock')
    await expect(joinPlayer(room, 'Ivy')).rejects.toThrow(/room locked/)

    await known.leave(true)
    await joinPlayer(room, 'Hal', token)
    await waitFor(() => playerByName(room, 'Hal')?.connected === true, 3000, 'known rejoin')

    host.send('host:lock', { locked: false })
    await waitFor(() => !room.state.locked, 3000, 'unlock')
    await joinPlayer(room, 'Ivy')
    await waitFor(() => room.state.players.size === 2)
  })

  it('ignores host messages from players', async () => {
    const { room } = await newSession()
    const player = await joinPlayer(room, 'Jo')
    await waitFor(() => room.state.players.size === 1)
    player.send('host:lock', { locked: true })
    player.send('host:begin', {})
    await sleep(150)
    expect(room.state.locked).toBe(false)
    expect(room.state.phase).toBe('lobby')
    expect(runtimeCalls).not.toContain('begin')
  })

  it('host:begin moves lobby → planning and calls the runtime once', async () => {
    const { room, hostSecret } = await newSession()
    const host = await joinHost(room, hostSecret)
    host.send('host:begin', {})
    await waitFor(() => room.state.phase === 'planning', 3000, 'planning')
    host.send('host:begin', {})
    host.send('host:next', {})
    await waitFor(() => runtimeCalls.includes('next'), 3000, 'next')
    expect(runtimeCalls.filter((c) => c === 'begin')).toHaveLength(1)
  })

  it('pause freezes the phase timer and resume restores it', async () => {
    const { room, hostSecret } = await newSession()
    const host = await joinHost(room, hostSecret)
    host.send('host:begin', {})
    await waitFor(() => room.state.phase === 'planning')
    room.state.phaseEndsAt = Date.now() + 10_000

    host.send('host:pause', {})
    await waitFor(() => room.state.paused, 3000, 'pause')
    expect(room.state.phaseEndsAt).toBe(0)
    host.send('host:resume', {})
    await waitFor(() => !room.state.paused, 3000, 'resume')
    const remaining = room.state.phaseEndsAt - Date.now()
    expect(remaining).toBeGreaterThan(9_000)
    expect(remaining).toBeLessThanOrEqual(10_000)
    expect(runtimeCalls.some((c) => c.startsWith('pause:'))).toBe(true)
    expect(runtimeCalls.some((c) => c.startsWith('resume:'))).toBe(true)
  })

  it('host:pace: host and remote only, valid steps only, rate limited per room (T7.16)', async () => {
    const { room, hostSecret } = await newSession()
    const host = await joinHost(room, hostSecret)
    const remote = await colyseus.connectTo(room, { role: 'remote', hostSecret })
    const player = await joinPlayer(room, 'Pia')
    await waitFor(() => room.state.players.size === 1)
    player.send('host:pace', { pace: 2 })
    host.send('host:pace', { pace: 3 })
    host.send('host:pace', { pace: '2' })
    remote.send('host:pace', { pace: 1.5 })
    await waitFor(() => runtimeCalls.includes('pace:1.5'), 3000, 'remote pace')
    expect(runtimeCalls.filter((c) => c.startsWith('pace:'))).toEqual(['pace:1.5'])
    // Host and remote share one bucket: a burst, then the rest is dropped.
    for (let i = 0; i < 12; i++) (i % 2 ? host : remote).send('host:pace', { pace: 0.75 })
    await sleep(200)
    const forwarded = runtimeCalls.filter((c) => c === 'pace:0.75').length
    expect(forwarded).toBeGreaterThanOrEqual(PACE_BURST - 1)
    expect(forwarded).toBeLessThanOrEqual(PACE_BURST + 1) // +1: refill while sending
  })

  it('pauses automatically when the host disconnects after the lobby', async () => {
    const { room, hostSecret } = await newSession()
    const host = await joinHost(room, hostSecret)
    host.send('host:begin', {})
    await waitFor(() => room.state.phase === 'planning')
    host.reconnection.enabled = false
    await host.leave(false)
    await waitFor(() => room.state.paused, 3000, 'auto pause')
  })

  it('stays unpaused when the host disconnects in the lobby', async () => {
    const { room, hostSecret } = await newSession()
    const host = await joinHost(room, hostSecret)
    await host.leave(true)
    await sleep(100)
    expect(room.state.paused).toBe(false)
  })
})

describe('player messages', () => {
  it('answers ping with pong {t, serverNow}', async () => {
    const { room } = await newSession()
    const client = await joinPlayer(room, 'Kim')
    const pong = client.waitForMessage('pong')
    client.send('ping', { t: 123 })
    const msg = await pong
    expect(msg.t).toBe(123)
    expect(Math.abs(msg.serverNow - Date.now())).toBeLessThan(1000)
  })

  it('rerolls the avatar in the lobby only', async () => {
    const { room, hostSecret } = await newSession()
    const host = await joinHost(room, hostSecret)
    const client = await joinPlayer(room, 'Lou')
    await waitFor(() => room.state.players.size === 1)
    const player = playerByName(room, 'Lou')
    if (!player) throw new Error('player missing')
    const first = player.avatar
    client.send('avatar:reroll', {})
    await waitFor(() => player.avatar !== first, 3000, 'reroll')

    host.send('host:begin', {})
    await waitFor(() => room.state.phase === 'planning')
    const second = player.avatar
    client.send('avatar:reroll', {})
    await sleep(150)
    expect(player.avatar).toBe(second)
  })

  it('sets a chosen look in the lobby and drops unknown values and later changes', async () => {
    const { room, hostSecret } = await newSession()
    const host = await joinHost(room, hostSecret)
    const client = await joinPlayer(room, 'Pia')
    await waitFor(() => room.state.players.size === 1)
    const player = playerByName(room, 'Pia')
    if (!player) throw new Error('player missing')
    const look = JSON.stringify({ color: '#009E73', accessory: 'halo' })
    client.send('avatar:set', { color: '#009E73', accessory: 'halo' })
    await waitFor(() => player.avatar === look, 3000, 'set')

    client.send('avatar:set', { color: '#123456', accessory: 'halo' })
    client.send('avatar:set', { color: '#009E73', accessory: 'jetpack' })
    await sleep(150)
    expect(player.avatar).toBe(look)

    host.send('host:begin', {})
    await waitFor(() => room.state.phase === 'planning')
    client.send('avatar:set', { color: '#E69F00', accessory: 'cap' })
    await sleep(150)
    expect(player.avatar).toBe(look)
  })

  it('forwards mode messages to the runtime', async () => {
    const { room } = await newSession()
    const client = await joinPlayer(room, 'Max')
    await waitFor(() => room.state.players.size === 1)
    const id = playerByName(room, 'Max')?.id
    client.send('mode', { type: 'answer', data: { choice: 2 } })
    await waitFor(() => runtimeCalls.includes(`mode:${id}:answer`), 3000, 'mode message')
  })

  it('drops invalid and unknown messages without disconnecting the client', async () => {
    const { room, hostSecret } = await newSession()
    const host = await joinHost(room, hostSecret)
    const client = await joinPlayer(room, 'Ned')
    await waitFor(() => room.state.players.size === 1)
    let left = false
    client.onLeave(() => {
      left = true
    })
    client.send('ping', { t: 'not a number' })
    client.send('ping')
    client.send('nonsense', { a: 1 })
    client.send(42, 'x')
    client.send('mode', { data: 1 })
    host.send('host:kick', { playerId: 123 })
    host.send('host:lock', { locked: 'yes' })
    await sleep(150)
    expect(left).toBe(false)
    expect(room.state.players.size).toBe(1)
    expect(room.state.locked).toBe(false)

    const pong = client.waitForMessage('pong')
    client.send('ping', { t: 1 })
    await expect(pong).resolves.toMatchObject({ t: 1 })
  })

  it('rate-limits each client to 20 messages per second', async () => {
    const { room } = await newSession()
    const client = await joinPlayer(room, 'Oli')
    let pongs = 0
    client.onMessage('pong', () => {
      pongs++
    })
    for (let i = 0; i < 40; i++) client.send('ping', { t: i })
    await sleep(300)
    expect(pongs).toBeGreaterThanOrEqual(20)
    expect(pongs).toBeLessThan(28)
    expect(room.state.players.size).toBe(1)
  })
})

describe('secrets', () => {
  it('never puts the host secret or player tokens into the synced state', async () => {
    const { room, hostSecret } = await newSession()
    const host = await joinHost(room, hostSecret)
    const tokens = [randomUUID(), randomUUID()]
    const a = await joinPlayer(room, 'Pia', tokens[0])
    await joinPlayer(room, 'Quinn', tokens[1])
    await waitFor(() => room.state.players.size === 2)
    await waitFor(() => a.state.players.size === 2)

    const serverJson = JSON.stringify(room.state.toJSON())
    const hostJson = JSON.stringify(host.state.toJSON())
    const playerJson = JSON.stringify(a.state.toJSON())
    for (const json of [serverJson, hostJson, playerJson]) {
      expect(json).not.toContain(hostSecret)
      for (const t of tokens) expect(json).not.toContain(t)
      expect(json).not.toMatch(/token|secret/i)
    }
    expect(Object.keys(room.state.toJSON()).sort()).toEqual(
      [
        'code',
        'packSlug',
        'locked',
        'modeId',
        'modePhase',
        'modeView',
        'pace',
        'paused',
        'phase',
        'phaseEndsAt',
        'planView',
        'players',
        'roundCount',
        'roundIndex',
        'spritePack',
        'theme',
      ].sort(),
    )
    for (const p of Object.values(room.state.toJSON().players)) {
      expect(Object.keys(p).sort()).toEqual([
        'avatar',
        'coins',
        'connected',
        'drawn',
        'drawnKind',
        'id',
        'level',
        'name',
        'score',
        'team',
      ])
    }
  })
})

describe('GameRoom drawn faces (T5.5)', () => {
  it('saves a face in the lobby, serves it as SVG, and lets the host remove it', async () => {
    const { room, hostSecret } = await newSession()
    const host = await joinHost(room, hostSecret)
    const player = await joinPlayer(room, 'Pia')
    await waitFor(() => room.state.players.size === 1)
    const id = playerByName(room, 'Pia')?.id ?? ''
    player.send('avatar:stroke', { id: 1, c: 0, w: 1, p: [100, 100, 400, 400, 600, 300] })
    player.send('avatar:save', {})
    await waitFor(() => playerByName(room, 'Pia')?.drawn === 1, 3000, 'face saved')
    expect(playerByName(room, 'Pia')?.drawnKind).toBe('face')
    expect(room.faceSvg(id)).toMatch(/^<svg .*<rect .*<path /)
    // Invalid chunks are ignored.
    player.send('avatar:stroke', { id: 2, c: 9, w: 1, p: [1, 1] })
    host.send('host:removeFace', { playerId: id })
    await waitFor(() => playerByName(room, 'Pia')?.drawn === 0, 3000, 'face removed')
    expect(room.faceSvg(id)).toBeNull()
    expect(playerByName(room, 'Pia')?.drawnKind).toBe('')
  })

  it('saves a whole-character drawing as a transparent SVG; the remote and the owner can remove it', async () => {
    const { room, hostSecret } = await newSession()
    const host = await joinHost(room, hostSecret)
    const player = await joinPlayer(room, 'Pia')
    await waitFor(() => room.state.players.size === 1)
    const id = playerByName(room, 'Pia')?.id ?? ''
    player.send('avatar:stroke', { id: 1, c: 0, w: 1, p: [100, 100, 400, 400, 600, 300] })
    player.send('avatar:save', { kind: 'body' })
    await waitFor(() => playerByName(room, 'Pia')?.drawn === 1, 3000, 'body saved')
    expect(playerByName(room, 'Pia')?.drawnKind).toBe('body')
    const svg = room.faceSvg(id) ?? ''
    expect(svg).toMatch(/<path /)
    expect(svg).not.toContain('<rect')
    host.send('host:removeFace', { playerId: id })
    await waitFor(() => playerByName(room, 'Pia')?.drawn === 0, 3000, 'body removed by remote')
    expect(room.faceSvg(id)).toBeNull()
    expect(playerByName(room, 'Pia')?.drawnKind).toBe('')
    // Saving again as a face replaces the kind; an unknown kind is rejected.
    player.send('avatar:stroke', { id: 3, c: 0, w: 1, p: [10, 10, 50, 50] })
    player.send('avatar:save', { kind: 'cat' })
    player.send('avatar:save', { kind: 'face' })
    await waitFor(() => playerByName(room, 'Pia')?.drawnKind === 'face', 3000, 'face saved again')
    player.send('avatar:remove', {})
    await waitFor(() => playerByName(room, 'Pia')?.drawn === 0, 3000, 'removed by owner')
  })

  it('trims a face to the face cap but lets a body keep more points', async () => {
    const { room } = await newSession()
    const player = await joinPlayer(room, 'Pia')
    await waitFor(() => room.state.players.size === 1)
    const id = playerByName(room, 'Pia')?.id ?? ''
    const stroke = (sid: number) => ({
      id: sid,
      c: 0,
      w: 1,
      p: Array.from({ length: 300 }, (_, i) => (i % 2 === 0 ? 10 + (i % 90) : 20 + sid)),
    })
    // 20 strokes of 150 points = 3000 points: over the face cap (2500), under the body cap (4000).
    for (let i = 1; i <= 20; i++) player.send('avatar:stroke', stroke(i))
    player.send('avatar:save', { kind: 'face' })
    await waitFor(() => playerByName(room, 'Pia')?.drawn === 1, 5000, 'face saved')
    expect((room.faceSvg(id)?.match(/<path /g) ?? []).length).toBe(16)
    player.send('avatar:save', { kind: 'body' })
    await waitFor(() => playerByName(room, 'Pia')?.drawn === 2, 5000, 'body saved')
    expect((room.faceSvg(id)?.match(/<path /g) ?? []).length).toBe(20)
  })
})
