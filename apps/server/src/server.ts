import {
  createServer,
  type Server as HttpServer,
  type IncomingMessage,
  type ServerResponse,
} from 'node:http'
import type { AddressInfo } from 'node:net'
import { networkInterfaces } from 'node:os'
import { join } from 'node:path'
import { createOpenAiProvider } from '@afterparty/generator'
import { directorModes, implementedModeIds, serverModeById } from '@afterparty/registry/server'
import { Server } from '@colyseus/core'
import { WebSocketTransport } from '@colyseus/ws-transport'
import type { ScryptParams } from './accounts/password.ts'
import { type AccountLimits, accountRoutes } from './accounts/routes.ts'
import { AccountStore } from './accounts/store.ts'
import type { ServerConfig } from './config.ts'
import { engineRoutes } from './engines/routes.ts'
import { engineEndpoint, engineView } from './engines/schema.ts'
import { createEngineStore } from './engines/store.ts'
import { GameRoom, type GameRoomDeps } from './game/game-room.ts'
import { createRoundRunner } from './game/round-runner.ts'
import { GAME_ROOM, SessionTickets } from './game/sessions.ts'
import { createGeneration, type Generation, type GenerationOptions } from './generate/routes.ts'
import { createHttpHandler } from './http.ts'
import { createLocalAi, type LocalAi, type LocalAiOptions } from './local-ai/manager.ts'
import { localAiRoutes } from './local-ai/routes.ts'
import { createLogger, type Logger } from './log.ts'
import { type Interfaces, joinBase, joinUrlFor } from './net.ts'
import { createImportRoutes, type ImportOptions } from './pack-import/routes.ts'
import { packItemRoutes } from './pack-items.ts'
import { PackStore } from './packs.ts'
import { SpriteStore, spriteRoutes } from './sprites.ts'

export interface StartOptions {
  /** Overrides for GameRoom (shorter timers in tests, a real ModeRuntime later). */
  room?: Partial<Omit<GameRoomDeps, 'tickets' | 'log' | 'joinInfo'>>
  log?: Logger
  interfaces?: () => Interfaces
  /** Register SIGINT/SIGTERM handlers (Colyseus graceful shutdown). Default true. */
  handleSignals?: boolean
  /** Pack generation overrides (fake ingest/provider in tests, the managed model in T7.10). */
  generation?: Partial<Omit<GenerationOptions, 'packsDir' | 'studioPassword' | 'log'>>
  /** Local model manager overrides (fake runtime, local download servers in tests). */
  localAi?: Partial<Omit<LocalAiOptions, 'modelsDir' | 'packsDir' | 'log'>>
  /** Account rate limits (tests use tight ones). */
  accountLimits?: Partial<AccountLimits>
  /** Tests only: cheaper scrypt cost for new account passwords. */
  accountScrypt?: ScryptParams
  /** Pack import overrides (tests use a loose rate limit). */
  packImport?: Pick<ImportOptions, 'rateLimit'>
}

export interface RunningServer {
  gameServer: Server
  httpServer: HttpServer
  port: number
  tickets: SessionTickets
  packs: PackStore
  sprites: SpriteStore
  accounts: AccountStore
  generation: Generation
  localAi: LocalAi
  shutdown(): Promise<void>
}

type Listener = (req: IncomingMessage, res: ServerResponse) => void

/**
 * Boots Colyseus (@colyseus/core + ws-transport on our own `http.Server`) and the HTTP API.
 *
 * Colyseus binds its router (matchmaking routes, CORS) as a `request` listener during `listen()`
 * and answers 404 for everything else, so after listening we put our handler in front and pass
 * only Colyseus paths (`/matchmake/*`, `/__healthcheck`) on to its listener.
 */
export async function startServer(
  config: ServerConfig,
  opts: StartOptions = {},
): Promise<RunningServer> {
  const log = opts.log ?? createLogger(config.logLevel)
  const interfaces = opts.interfaces ?? networkInterfaces
  const httpServer = createServer()
  const gameServer = new Server({
    transport: new WebSocketTransport({ server: httpServer }),
    greet: false,
    gracefullyShutdown: opts.handleSignals ?? true,
  })

  const tickets = new SessionTickets()
  const packs = new PackStore(config.packsDir)
  const sprites = new SpriteStore(config.spritesDir)
  const accounts = new AccountStore(join(config.contentDir, 'accounts.json'), { log })
  let port = config.port
  const base = () => joinBase({ publicUrl: config.publicUrl, port, interfaces: interfaces() })

  gameServer.define(GAME_ROOM, GameRoom, {
    deps: {
      createRuntime: (handle) =>
        createRoundRunner(handle, {
          modes: serverModeById,
          directorModes,
          implementedModes: implementedModeIds,
          log,
          sessionsDir: join(config.contentDir, 'sessions'),
        }),
      ...opts.room,
      tickets,
      log,
      accounts,
      joinInfo: (code: string) => {
        const b = base()
        return { joinUrl: joinUrlFor(b, code), loopbackOnly: b.loopbackOnly }
      },
    },
  })

  await gameServer.listen(config.port, config.host)
  port = (httpServer.address() as AddressInfo).port
  // ColyseusTestServer (@colyseus/testing) reads the port from here; it is the requested port (0 in tests).
  ;(gameServer as unknown as { port: number }).port = port

  const colyseusListeners = httpServer.listeners('request') as Listener[]
  httpServer.removeAllListeners('request')
  const localAi = createLocalAi({
    createProvider: (m) =>
      createOpenAiProvider({
        baseUrl: m.baseUrl,
        model: m.model,
        ...(m.apiKey ? { apiKey: m.apiKey } : {}),
      }),
    llamaServerPath: config.llamaServerPath,
    ollamaUrl: config.ollamaUrl,
    // Called later, when `generation` exists: nothing stops llama-server under a managed job (D88).
    generationUsesModel: () =>
      generation.queue.someActive((job) => job.provider?.kind === 'managed'),
    ...opts.localAi,
    modelsDir: config.modelsDir,
    packsDir: config.packsDir,
    log,
  })
  const engines = createEngineStore(join(config.contentDir, 'engines.json'))
  const generation = createGeneration({
    engineList: () => engines.list().map(engineView),
    engines: (id) => {
      const e = engines.get(id)
      return e ? engineEndpoint(e) : undefined
    },
    // A test that injects its own managed model also decides its availability.
    ...(opts.generation?.managed
      ? {}
      : {
          managed: localAi.managed,
          managedAvailable: localAi.managedAvailable,
          managedTestRunning: localAi.sampleRunning,
        }),
    ...opts.generation,
    packsDir: config.packsDir,
    studioPassword: config.studioPassword,
    log,
  })
  const api = createHttpHandler({
    version: config.version,
    packs,
    sprites,
    tickets,
    studioPassword: config.studioPassword,
    webDistDir: config.webDistDir,
    sessionsDir: join(config.contentDir, 'sessions'),
    joinBase: base,
    log,
    extraRoutes: [
      ...packItemRoutes({ packs, studioPassword: config.studioPassword }),
      ...generation.routes,
      ...createImportRoutes({
        packsDir: config.packsDir,
        studioPassword: config.studioPassword,
        log,
        isBusy: (slug) => generation.queue.busy(slug),
        ...opts.packImport,
      }),
      ...spriteRoutes(sprites, config.studioPassword),
      ...accountRoutes({
        store: accounts,
        studioPassword: config.studioPassword,
        log,
        limits: opts.accountLimits,
        scryptParams: opts.accountScrypt,
        trustProxy: config.trustProxy,
      }),
      ...engineRoutes({ store: engines, studioPassword: config.studioPassword, log }),
      ...localAiRoutes({
        localAi,
        engines,
        studioPassword: config.studioPassword,
        packsDir: config.packsDir,
      }),
    ],
  })
  httpServer.on('request', (req: IncomingMessage, res: ServerResponse) => {
    void api(req, res, () => {
      for (const l of colyseusListeners) l.call(httpServer, req, res)
    })
  })

  return {
    gameServer,
    httpServer,
    port,
    tickets,
    packs,
    sprites,
    accounts,
    generation,
    localAi,
    shutdown: async () => {
      await generation.queue.close()
      await localAi.close()
      await gameServer.gracefullyShutdown(false)
      // XP awarded by rooms is saved in the background: write what is still pending.
      await accounts.save().catch((e) => log.warn('accounts not saved', { error: String(e) }))
    },
  }
}
