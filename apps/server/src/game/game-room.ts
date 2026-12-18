import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto'
import { maskProfanity, sanitizeName, TokenBucket, uniqueName } from '@afterparty/engine'
import type { PackRuntime } from '@afterparty/pack-schema'
import { isLookUnlockedAt, levelForXp } from '@afterparty/theme/progress'
import {
  addChunk,
  type Drawing,
  type DrawnKind,
  drawingSvg,
  fitToPoints,
  isChunk,
  MAX_BODY_POINTS,
  maxPointsFor,
  pointCount,
  undoStroke,
} from '@afterparty/theme/strokes'
import {
  type Client,
  CloseCode,
  type Deferred,
  ErrorCode,
  matchMaker,
  Room,
  ServerError,
} from '@colyseus/core'
import { accountAwards } from '../accounts/award.ts'
import type { AccountStore } from '../accounts/store.ts'
import type { Logger } from '../log.ts'
import { type Avatar, randomAvatar } from './avatar.ts'
import {
  type ClientMessage,
  type ClientMessageType,
  clientMessageSchemas,
  isClientMessageType,
  type JoinOptions,
  joinOptionsSchema,
  type SessionSetup,
} from './messages.ts'
import {
  createStubRuntime,
  type ModeRuntime,
  type ModeRuntimeFactory,
  type RoomHandle,
} from './mode-runtime.ts'
import { uniqueRoomCode } from './room-code.ts'
import type { SessionTickets } from './sessions.ts'
import { GameState, type Phase, PlayerState } from './state.ts'

/** Everything GameRoom needs from the outside, passed as `define()` default options. */
export interface GameRoomDeps {
  tickets: SessionTickets
  log: Logger
  /** Optional player accounts (T7.15): XP at session end, unlock checks. */
  accounts?: AccountStore
  createRuntime?: ModeRuntimeFactory
  /** Join URL for the host's QR code, per room code. */
  joinInfo?: (code: string) => { joinUrl: string; loopbackOnly: boolean }
  /** Reconnection window after an unexpected disconnect (architecture §3: 60 s). */
  reconnectSeconds?: number
  /** Dispose after this long without any accepted message or join (30 min). */
  inactivityMs?: number
  /** Dispose this long after the phase became 'ended' (10 min). */
  endedDisposeMs?: number
  /** How often the inactivity check runs. */
  inactivityCheckMs?: number
  /** Messages per second per client (20) and for `mode` messages of type 'stroke' (30). */
  messagesPerSecond?: number
  strokesPerSecond?: number
  now?: () => number
}

export const MAX_CLIENTS = 151
/** Pace changes (T7.16): enough for 0.75x -> 2x in one go, then two per second. */
export const PACE_BURST = 5
export const PACE_PER_SECOND = 2

type Role = 'host' | 'remote' | 'player'

type AuthResult =
  | { role: 'host' | 'remote' }
  | {
      role: 'player'
      playerToken: string
      knownPlayerId: string | null
      name: string
      /** Account of a valid login token in the join options; null = guest. */
      accountId: string | null
    }

interface ClientData {
  role: Role
  playerId?: string
}

type GameClient = Client<{ userData: ClientData; auth: AuthResult }>

/** Server-only data per player. Never synced. */
interface PlayerRecord {
  token: string
  sessionId: string | null
  /** Pending Colyseus reconnection while the player is dropped. */
  reconnection: Deferred<Client> | null
  /** Account the player joined with (T7.15); server-only, never synced. */
  accountId: string | null
}

/** Codes of rooms in this process, reserved synchronously in onCreate (collision-safe). */
const activeCodes = new Set<string>()

function digest(s: string): Buffer {
  return createHash('sha256').update(s).digest()
}

/** Constant-time comparison (hashing first makes the lengths equal). */
export function secretsEqual(a: string, b: string): boolean {
  return timingSafeEqual(digest(a), digest(b))
}

function newPlayerId(): string {
  return `p_${randomBytes(9).toString('base64url')}`
}

/** Releases a held seat now (Colyseus then calls onLeave for the old client). */
function cancelReconnection(d: Deferred<Client> | null, reason: string) {
  if (d && typeof d.reject === 'function') d.reject(new Error(reason))
}

function deny(message: string): never {
  throw new ServerError(ErrorCode.AUTH_FAILED, message)
}

export class GameRoom extends Room<{ state: GameState; client: GameClient }> {
  maxClients = MAX_CLIENTS
  /** We dispose ourselves (inactivity / ended timers); the host may not have joined yet. */
  autoDispose = false

  private deps!: Required<Omit<GameRoomDeps, 'joinInfo' | 'accounts'>> &
    Pick<GameRoomDeps, 'joinInfo' | 'accounts'>
  private hostSecret = ''
  private pack!: PackRuntime
  private setup!: SessionSetup
  private seed = 0
  private runtime!: ModeRuntime
  private lastActivity = 0
  private endedTimer: (() => void) | null = null
  /** null = no phase timer was running when paused. */
  private pausedRemainingMs: number | null = null
  /** Finished sessions in this room (play again starts another): the account award key. */
  private finals = 0

  private readonly records = new Map<string, PlayerRecord>()
  private readonly tokenToPlayer = new Map<string, string>()
  private readonly blockedTokens = new Set<string>()
  private readonly buckets = new Map<string, { normal: TokenBucket; stroke: TokenBucket }>()
  /** `host:pace` for the whole room (host and remote share it): a burst of steps, then 2/s (D92). */
  private readonly paceBucket = new TokenBucket(PACE_BURST, PACE_PER_SECOND)
  /** Drawn avatar faces (T5.5): the draft while drawing and the saved face per player id. */
  private readonly faceDrafts = new Map<string, Drawing>()
  private readonly faces = new Map<string, { kind: DrawnKind; drawing: Drawing }>()

  /** SVG of a player's saved face, or null (served by `GET /api/rooms/:code/faces/:id.svg`). */
  faceSvg(playerId: string): string | null {
    const face = this.faces.get(playerId)
    // A whole-character drawing is transparent so it replaces the stick figure.
    return face ? drawingSvg(face.drawing, face.kind === 'body' ? null : '#FFFFFF') : null
  }

  /** Read once by `createSession` (same process) to answer `POST /api/sessions`. */
  get hostSecretForCreator(): string {
    return this.hostSecret
  }

  onCreate(options: { ticket?: unknown; deps?: GameRoomDeps }) {
    const deps = options.deps
    if (!deps) throw new Error('GameRoom: deps missing (define the room with createGameServer)')
    const ticket = deps.tickets.take(options.ticket)
    if (!ticket)
      throw new ServerError(ErrorCode.AUTH_FAILED, 'rooms are created via POST /api/sessions')

    const code = uniqueRoomCode(
      (c) => activeCodes.has(c) || matchMaker.getLocalRoomById(c) !== undefined,
    )
    activeCodes.add(code)
    this.roomId = code

    this.deps = {
      createRuntime: createStubRuntime,
      reconnectSeconds: 60,
      inactivityMs: 30 * 60_000,
      endedDisposeMs: 10 * 60_000,
      inactivityCheckMs: 30_000,
      messagesPerSecond: 20,
      strokesPerSecond: 30,
      now: Date.now,
      ...deps,
    }
    this.pack = ticket.pack
    this.setup = ticket.setup
    this.hostSecret = randomBytes(32).toString('base64url')
    this.seed = randomInt(0, 2 ** 32 - 1)
    this.state = new GameState({
      code,
      packSlug: ticket.pack.slug,
      spritePack: ticket.setup.settings?.spritePack ?? '',
      theme: ticket.setup.settings?.theme ?? '',
    })
    this.lastActivity = this.deps.now()

    // Not listed for join()/joinOrCreate(); players join by code (joinById).
    void this.setPrivate(true)

    this.runtime = this.deps.createRuntime(this.handle())
    this.onMessage('*', (client, type, message) => this.handleMessage(client, type, message))
    this.clock.setInterval(() => {
      if (this.deps.now() - this.lastActivity >= this.deps.inactivityMs) {
        this.deps.log.info('room inactive, disposing', { code })
        void this.disconnect().catch(() => {})
      }
    }, this.deps.inactivityCheckMs)

    this.deps.log.info('room created', { code, pack: this.pack.slug })
  }

  // ---------------------------------------------------------------------------------------------
  // Joining
  // ---------------------------------------------------------------------------------------------

  onAuth(_client: GameClient, rawOptions: unknown): AuthResult {
    const parsed = joinOptionsSchema.safeParse(rawOptions)
    if (!parsed.success) deny('invalid join options')
    const options: JoinOptions = parsed.data

    if (options.role === 'host' || options.role === 'remote') {
      if (!secretsEqual(options.hostSecret, this.hostSecret)) deny('invalid host secret')
      return { role: options.role }
    }

    const token = options.playerToken
    if (this.blockedTokens.has(token)) deny('kicked')
    // An unknown or expired login just joins as a guest: accounts are never required to play.
    const accountId =
      (options.accountToken && this.deps.accounts?.accountForToken(options.accountToken)?.id) ||
      null
    const knownPlayerId = this.tokenToPlayer.get(token) ?? null
    if (knownPlayerId !== null) {
      return { role: 'player', playerToken: token, knownPlayerId, name: '', accountId }
    }
    if (this.state.locked) deny('room locked')
    const name = sanitizeName(options.name)
    if (name === null) deny('invalid name')
    return { role: 'player', playerToken: token, knownPlayerId: null, name, accountId }
  }

  onJoin(client: GameClient, _options: unknown, auth: AuthResult) {
    this.touch()
    this.buckets.set(client.sessionId, {
      normal: new TokenBucket(this.deps.messagesPerSecond, this.deps.messagesPerSecond),
      stroke: new TokenBucket(this.deps.strokesPerSecond, this.deps.strokesPerSecond),
    })

    if (auth.role !== 'player') {
      client.userData = { role: auth.role }
      const info = this.deps.joinInfo?.(this.roomId)
      if (info)
        client.send('host', {
          type: 'session',
          data: {
            ...info,
            packTitle: this.pack.pack.meta.title,
            deckPalette: this.pack.ingest.deckPalette,
            language: this.pack.pack.meta.language,
          },
        })
      return
    }

    // Rejoin with a known token: restore the same player (name, score, avatar).
    const knownId = auth.knownPlayerId
    const known = knownId !== null ? this.records.get(knownId) : undefined
    const knownState = knownId !== null ? this.state.players.get(knownId) : undefined
    if (knownId !== null && known && knownState) {
      this.detachOldSession(known)
      known.sessionId = client.sessionId
      known.reconnection = null
      knownState.connected = true
      // Logging in or out on the phone rejoins; it counts only before the game starts.
      if (this.state.phase === 'lobby') this.useAccount(known, knownState, auth.accountId)
      client.userData = { role: 'player', playerId: knownId }
      client.send('welcome', { playerId: knownId })
      this.runtime.onPlayerJoin(knownId, true)
      return
    }

    const id = newPlayerId()
    const names = [...this.state.players.values()].map((p) => p.name)
    const avatars = new Set([...this.state.players.values()].map((p) => p.avatar))
    const player = new PlayerState({
      id,
      name: uniqueName(auth.name, names),
      avatar: randomAvatar(Math.random, avatars),
      connected: true,
    })
    const record: PlayerRecord = {
      token: auth.playerToken,
      sessionId: client.sessionId,
      reconnection: null,
      accountId: null,
    }
    this.useAccount(record, player, auth.accountId)
    this.state.players.set(id, player)
    this.records.set(id, record)
    this.tokenToPlayer.set(auth.playerToken, id)
    client.userData = { role: 'player', playerId: id }
    client.send('welcome', { playerId: id })
    this.deps.log.debug('player joined', { code: this.roomId, playerId: id })
    this.runtime.onPlayerJoin(id, false)
  }

  /**
   * Links the seat to an account (or back to guest): the level badge, and the account's saved
   * look when it is unlocked, else a random unlocked one if the current look is locked.
   */
  private useAccount(record: PlayerRecord, player: PlayerState, accountId: string | null) {
    const account = accountId ? this.deps.accounts?.get(accountId) : null
    record.accountId = account?.id ?? null
    player.level = account ? levelForXp(account.xp) : 0
    if (!account) return
    const level = player.level
    const look = account.look
    if (look && isLookUnlockedAt(level, look)) player.avatar = JSON.stringify(look)
    else if (!this.lookAllowed(record, parseLook(player.avatar))) {
      const taken = new Set([...this.state.players.values()].map((p) => p.avatar))
      player.avatar = randomAvatar(Math.random, taken, player.avatar, (a) =>
        isLookUnlockedAt(level, a),
      )
    }
  }

  /** Guests may wear any known look (unverifiable, D82); accounts only their unlocks. */
  private lookAllowed(record: PlayerRecord, look: Avatar | null): boolean {
    if (!look) return false
    const account = record.accountId ? this.deps.accounts?.get(record.accountId) : null
    return !account || isLookUnlockedAt(levelForXp(account.xp), look)
  }

  /** Session end (T7.15): XP for every account that joined logged in, saved in the background. */
  private awardAccounts() {
    const store = this.deps.accounts
    if (!store) return
    const key = `${this.roomId}:${++this.finals}`
    const seats = [...this.records].map(([playerId, r]) => ({
      playerId,
      score: this.state.players.get(playerId)?.score ?? 0,
      accountId: r.accountId,
    }))
    for (const [accountId, xp] of accountAwards(seats, this.state.roundCount)) {
      const account = store.award(accountId, key, xp)
      if (!account) continue
      for (const [playerId, r] of this.records)
        if (r.accountId === accountId) {
          const p = this.state.players.get(playerId)
          if (p) p.level = levelForXp(account.xp)
        }
    }
    store
      .save()
      .catch((e) =>
        this.deps.log.warn('account XP not saved', { code: this.roomId, error: String(e) }),
      )
  }

  /** A second connection with the same token wins; the old one is closed or its seat released. */
  private detachOldSession(record: PlayerRecord) {
    cancelReconnection(record.reconnection, 'replaced')
    record.reconnection = null
    if (record.sessionId) {
      const old = this.clients.getById(record.sessionId)
      record.sessionId = null
      old?.leave(CloseCode.CONSENTED)
    }
  }

  // ---------------------------------------------------------------------------------------------
  // Leaving and reconnection
  // ---------------------------------------------------------------------------------------------

  onDrop(client: GameClient) {
    const data = client.userData
    this.buckets.delete(client.sessionId)
    if (!data) return
    if (data.role !== 'player') {
      this.holdSeat(client)
      if (data.role === 'host') this.pauseIfNoHost()
      return
    }
    if (!data.playerId) return
    const record = this.records.get(data.playerId)
    // Kicked, or replaced by a newer connection with the same token: no reconnection.
    if (!record || record.sessionId !== client.sessionId) return
    record.reconnection = this.holdSeat(client)
    const player = this.state.players.get(data.playerId)
    if (player) player.connected = false
    this.runtime.onPlayerLeave(data.playerId, false)
  }

  private holdSeat(client: GameClient): Deferred<Client> {
    const reconnection = this.allowReconnection(client, this.deps.reconnectSeconds)
    // Expiry/rejection is normal; Colyseus then calls onLeave. allowReconnection may also
    // return a plain rejected promise (client never fully joined), so handle both shapes.
    Promise.resolve(reconnection.promise ?? reconnection).catch(() => {})
    return reconnection
  }

  onReconnect(client: GameClient) {
    this.touch()
    this.buckets.set(client.sessionId, {
      normal: new TokenBucket(this.deps.messagesPerSecond, this.deps.messagesPerSecond),
      stroke: new TokenBucket(this.deps.strokesPerSecond, this.deps.strokesPerSecond),
    })
    const data = client.userData
    if (data?.role !== 'player' || !data.playerId) return
    const record = this.records.get(data.playerId)
    const player = this.state.players.get(data.playerId)
    if (!record || !player || record.sessionId !== client.sessionId) {
      throw new Error('reconnection denied')
    }
    record.reconnection = null
    player.connected = true
    client.send('welcome', { playerId: data.playerId })
    this.runtime.onPlayerJoin(data.playerId, true)
  }

  onLeave(client: GameClient) {
    this.buckets.delete(client.sessionId)
    const data = client.userData
    if (!data) return
    if (data.role === 'host') {
      this.pauseIfNoHost()
      return
    }
    if (data.role !== 'player' || !data.playerId) return
    const record = this.records.get(data.playerId)
    if (!record || record.sessionId !== client.sessionId) return
    record.sessionId = null
    record.reconnection = null
    const player = this.state.players.get(data.playerId)
    if (player?.connected) {
      player.connected = false
      this.runtime.onPlayerLeave(data.playerId, false)
    }
  }

  onDispose() {
    activeCodes.delete(this.roomId)
    this.runtime?.dispose()
    this.deps?.log.info('room disposed', { code: this.roomId })
  }

  private hostConnected(): boolean {
    return this.clients.some((c) => c.userData?.role === 'host')
  }

  /** Pause automatically when the host is gone (not in the lobby or after the game). */
  private pauseIfNoHost() {
    const phase = this.state.phase
    if (this.hostConnected() || phase === 'lobby' || phase === 'ended' || this.state.paused) return
    this.deps.log.info('host disconnected, pausing', { code: this.roomId })
    this.pause()
  }

  // ---------------------------------------------------------------------------------------------
  // Messages
  // ---------------------------------------------------------------------------------------------

  private handleMessage(client: GameClient, type: string | number, payload: unknown) {
    const data = client.userData
    const buckets = this.buckets.get(client.sessionId)
    if (!data || !buckets) return

    const isStroke =
      type === 'avatar:stroke' ||
      (type === 'mode' &&
        typeof payload === 'object' &&
        payload !== null &&
        (payload as { type?: unknown }).type === 'stroke')
    if (!(isStroke ? buckets.stroke : buckets.normal).allow(this.deps.now())) {
      this.deps.log.debug('rate limited', { code: this.roomId, sessionId: client.sessionId })
      return
    }
    if (!isClientMessageType(type)) {
      this.deps.log.debug('unknown message dropped', {
        code: this.roomId,
        type: String(type).slice(0, 32),
      })
      return
    }
    const parsed = clientMessageSchemas[type].safeParse(payload)
    if (!parsed.success) {
      this.deps.log.debug('invalid message dropped', { code: this.roomId, type })
      return
    }
    if (type.startsWith('host:') && data.role === 'player') {
      this.deps.log.debug('host message from player dropped', { code: this.roomId, type })
      return
    }
    if (
      (type === 'mode' ||
        type === 'avatar:reroll' ||
        type === 'avatar:set' ||
        type === 'feedback' ||
        type === 'shop:buy' ||
        type === 'bets:act') &&
      data.role !== 'player'
    )
      return

    this.touch()
    this.dispatch(client, data, type, parsed.data)
  }

  private dispatch(client: GameClient, data: ClientData, type: ClientMessageType, msg: unknown) {
    switch (type) {
      case 'ping': {
        const { t } = msg as ClientMessage<'ping'>
        client.send('pong', { t, serverNow: this.deps.now() })
        return
      }
      case 'mode': {
        const m = msg as ClientMessage<'mode'>
        if (data.playerId) this.runtime.onModeMessage(data.playerId, m.type, m.data)
        return
      }
      case 'shop:buy': {
        const m = msg as ClientMessage<'shop:buy'>
        if (data.playerId) this.runtime.onShop(data.playerId, m.powerUp)
        return
      }
      case 'bets:act': {
        const m = msg as ClientMessage<'bets:act'>
        if (data.playerId) this.runtime.onBet(data.playerId, m.choice)
        return
      }
      case 'avatar:reroll': {
        const player = data.playerId ? this.state.players.get(data.playerId) : undefined
        const record = data.playerId ? this.records.get(data.playerId) : undefined
        if (!player || !record || this.state.phase !== 'lobby') return
        const taken = new Set([...this.state.players.values()].map((p) => p.avatar))
        player.avatar = randomAvatar(Math.random, taken, player.avatar, (a) =>
          this.lookAllowed(record, a),
        )
        return
      }
      case 'avatar:set': {
        const player = data.playerId ? this.state.players.get(data.playerId) : undefined
        const record = data.playerId ? this.records.get(data.playerId) : undefined
        if (!player || !record || this.state.phase !== 'lobby') return
        const { color, accessory } = msg as ClientMessage<'avatar:set'>
        if (!this.lookAllowed(record, { color, accessory })) {
          this.deps.log.debug('locked look refused', { code: this.roomId })
          return
        }
        player.avatar = JSON.stringify({ color, accessory })
        if (record.accountId) {
          this.deps.accounts?.setLook(record.accountId, { color, accessory })
          this.deps.accounts?.save().catch(() => {})
        }
        return
      }
      case 'avatar:stroke':
      case 'avatar:undo':
      case 'avatar:clear':
      case 'avatar:save':
      case 'avatar:remove':
        if (data.playerId) this.face(data.playerId, type, msg)
        return
      case 'host:removeFace': {
        const id = (msg as ClientMessage<'host:removeFace'>).playerId
        this.faceDrafts.delete(id)
        this.removeFace(id)
        return
      }
      case 'host:begin':
        if (this.state.phase !== 'lobby') return
        this.setPhase('planning')
        this.runtime.onBegin()
        return
      case 'host:next':
        if (this.state.phase !== 'lobby') this.runtime.onNext()
        return
      case 'host:skipRound':
        if (this.state.phase !== 'lobby') this.runtime.onSkipRound()
        return
      case 'host:pause':
        this.pause()
        return
      case 'host:resume':
        this.resume()
        return
      case 'host:pace':
        if (!this.paceBucket.allow(this.deps.now())) {
          this.deps.log.debug('pace change rate limited', { code: this.roomId })
          return
        }
        this.runtime.onPace((msg as ClientMessage<'host:pace'>).pace)
        return
      case 'host:kick':
        this.kick((msg as ClientMessage<'host:kick'>).playerId)
        return
      case 'host:lock':
        this.state.locked = (msg as ClientMessage<'host:lock'>).locked
        return
      case 'host:hide':
        this.runtime.onHostMessage({
          type: 'hide',
          entryId: (msg as ClientMessage<'host:hide'>).entryId,
        })
        return
      case 'host:voidItem':
        this.runtime.onHostMessage({
          type: 'voidItem',
          itemId: (msg as ClientMessage<'host:voidItem'>).itemId,
        })
        return
      case 'host:playAgain':
        if (this.state.phase === 'final' || this.state.phase === 'ended')
          this.runtime.onHostMessage({ type: 'playAgain' })
        return
      case 'host:buzz':
        this.runtime.onHostMessage({ type: 'buzz' })
        return
      case 'host:moderation':
        this.runtime.onHostMessage({ type: 'moderation' })
        return
      case 'host:report':
        this.runtime.onHostMessage({ type: 'report' })
        return
      case 'feedback': {
        const m = msg as ClientMessage<'feedback'>
        if (!data.playerId) return
        if (this.state.phase !== 'final' && this.state.phase !== 'ended') return
        const text = maskProfanity(m.text.replace(/\s+/g, ' ').trim())
        if (!text && !m.rating) return
        this.runtime.onFeedback(data.playerId, text, m.rating ?? null)
        return
      }
      case 'host:rerollRound':
        this.runtime.onHostMessage({
          type: 'rerollRound',
          roundIndex: (msg as ClientMessage<'host:rerollRound'>).roundIndex,
        })
        return
    }
  }

  /** Drawn avatar faces, lobby only (T5.5). `drawn` in the synced state is the face version. */
  private face(playerId: string, type: string, msg: unknown) {
    const player = this.state.players.get(playerId)
    if (!player || this.state.phase !== 'lobby') return
    const draft = this.faceDrafts.get(playerId) ?? []
    this.faceDrafts.set(playerId, draft)
    if (type === 'avatar:stroke') {
      if (isChunk(msg) && pointCount(draft) + msg.p.length / 2 <= MAX_BODY_POINTS)
        addChunk(draft, msg)
    } else if (type === 'avatar:undo') undoStroke(draft)
    else if (type === 'avatar:clear') this.faceDrafts.set(playerId, [])
    else if (type === 'avatar:save') {
      const kind = (msg as ClientMessage<'avatar:save'>).kind
      const drawing = fitToPoints(draft, maxPointsFor(kind))
      if (drawing.length === 0) return
      this.faces.set(playerId, { kind, drawing })
      player.drawn = (player.drawn % 60000) + 1
      player.drawnKind = kind
    } else if (type === 'avatar:remove') {
      this.faceDrafts.set(playerId, [])
      this.removeFace(playerId)
    }
  }

  /** Removes a saved drawing of either kind (own request or presenter moderation). */
  private removeFace(playerId: string) {
    this.faces.delete(playerId)
    const p = this.state.players.get(playerId)
    if (p) {
      p.drawn = 0
      p.drawnKind = ''
    }
  }

  private pause() {
    if (this.state.paused) return
    const now = this.deps.now()
    const endsAt = this.state.phaseEndsAt
    this.pausedRemainingMs = endsAt > 0 ? Math.max(0, endsAt - now) : null
    this.state.paused = true
    this.state.phaseEndsAt = 0
    this.runtime.onPause(this.pausedRemainingMs ?? 0)
  }

  private resume() {
    if (!this.state.paused) return
    const remaining = this.pausedRemainingMs
    this.state.paused = false
    this.state.phaseEndsAt = remaining === null ? 0 : this.deps.now() + remaining
    this.pausedRemainingMs = null
    this.runtime.onResume(remaining ?? 0)
  }

  private kick(playerId: string) {
    const record = this.records.get(playerId)
    if (!record) return
    this.blockedTokens.add(record.token)
    this.tokenToPlayer.delete(record.token)
    this.records.delete(playerId)
    this.state.players.delete(playerId)
    cancelReconnection(record.reconnection, 'kicked')
    if (record.sessionId) {
      const client = this.clients.getById(record.sessionId)
      if (client) {
        client.send('kicked', {})
        client.leave(CloseCode.CONSENTED)
      }
    }
    this.deps.log.info('player kicked', { code: this.roomId, playerId })
    this.runtime.onPlayerLeave(playerId, true)
  }

  // ---------------------------------------------------------------------------------------------
  // Runtime handle
  // ---------------------------------------------------------------------------------------------

  private touch() {
    this.lastActivity = this.deps.now()
  }

  private setPhase(phase: Phase) {
    const entering = phase !== this.state.phase
    this.state.phase = phase
    if (entering && phase === 'final') this.awardAccounts()
    if (phase === 'ended' && !this.endedTimer) {
      const t = this.clock.setTimeout(() => {
        void this.disconnect().catch(() => {})
      }, this.deps.endedDisposeMs)
      this.endedTimer = () => t.clear()
    } else if (phase !== 'ended' && this.endedTimer) {
      this.endedTimer()
      this.endedTimer = null
    }
  }

  private clientsOf(playerId: string): GameClient[] {
    return this.clients.filter((c) => c.userData?.playerId === playerId)
  }

  private handle(): RoomHandle {
    return {
      state: this.state,
      code: this.roomId,
      pack: this.pack,
      setup: this.setup,
      seed: this.seed,
      now: () => this.deps.now(),
      setPhase: (phase) => this.setPhase(phase),
      setTimeout: (fn, ms) => {
        const t = this.clock.setTimeout(fn, ms)
        return () => t.clear()
      },
      sendPrivate: (playerId, data) => {
        const payload = { modeId: this.state.modeId, modePhase: this.state.modePhase, data }
        for (const c of this.clientsOf(playerId)) c.send('private', payload)
      },
      sendHost: (type, data) => {
        for (const c of this.clients) {
          if (c.userData?.role === 'host' || c.userData?.role === 'remote')
            c.send('host', { type, data })
        }
      },
      toast: (key, params = {}, playerId) => {
        const targets = playerId ? this.clientsOf(playerId) : this.clients
        for (const c of targets) c.send('toast', { key, params })
      },
    }
  }
}

function parseLook(json: string): Avatar | null {
  try {
    const v = JSON.parse(json) as Partial<Avatar> | null
    return v && typeof v.color === 'string' && typeof v.accessory === 'string'
      ? ({ color: v.color, accessory: v.accessory } as Avatar)
      : null
  } catch {
    return null
  }
}
