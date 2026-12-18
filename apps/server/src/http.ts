import type { IncomingMessage, ServerResponse } from 'node:http'
import { PackLoadError } from '@afterparty/pack-schema'
import { matchMaker } from '@colyseus/core'
import { createSessionBodySchema } from './game/messages.ts'
import { createSession, type SessionTickets } from './game/sessions.ts'
import { HttpError, type Route, readJsonBody, requireStudio, sendJson } from './http-util.ts'
import type { Logger } from './log.ts'
import { type JoinBase, joinUrlFor } from './net.ts'
import type { PackStore } from './packs.ts'
import { listSessions, readSessionReport, sessionIdSchema } from './sessions-store.ts'
import { type SpriteStore, withKnownSpritePack } from './sprites.ts'
import { sendFile, serveSpa } from './static.ts'

export interface HttpDeps {
  version: string
  packs: PackStore
  /** Sprite packs; without it no session can use one. */
  sprites?: SpriteStore
  tickets: SessionTickets
  studioPassword: string | undefined
  webDistDir: string
  /** Where the round runner saves session results; null disables the past-sessions API. */
  sessionsDir: string | null
  joinBase: () => JoinBase
  log: Logger
  /** More Studio routes (pack generation, T7.1), matched after the built-in ones. */
  extraRoutes?: Route[]
}

/** Paths Colyseus answers itself (matchmaking + its health check). */
export function isColyseusPath(pathname: string): boolean {
  return pathname.startsWith('/matchmake/') || pathname === '/__healthcheck'
}

/**
 * HTTP API (architecture §9). Returns a Node request listener; requests it does not handle go to
 * `next` (Colyseus' own router for /matchmake).
 */
export function createHttpHandler(deps: HttpDeps) {
  const routes: Route[] = [
    {
      method: 'GET',
      pattern: /^\/api\/health$/,
      handler: (_req, res) => sendJson(res, 200, { ok: true, version: deps.version }),
    },
    {
      method: 'GET',
      pattern: /^\/api\/packs$/,
      handler: (req, res) => {
        requireStudio(req, deps.studioPassword)
        sendJson(res, 200, { packs: deps.packs.list() })
      },
    },
    {
      method: 'GET',
      pattern: /^\/api\/packs\/([^/]+)$/,
      handler: (req, res, [slug = '']) => {
        requireStudio(req, deps.studioPassword)
        const pack = loadOr404(deps, slug)
        sendJson(res, 200, {
          slug: pack.slug,
          updatedAt: deps.packs.updatedAt(slug),
          pack: pack.pack,
          ingest: pack.ingest,
          items: pack.items,
          disabledItems: pack.disabledItems,
          overrides: pack.overrides,
          orphanedOverrides: pack.orphanedOverrides,
        })
      },
    },
    {
      // Past sessions (T6.5). Listed before POST /api/sessions, which shares the path.
      method: 'GET',
      pattern: /^\/api\/sessions$/,
      handler: async (req, res) => {
        requireStudio(req, deps.studioPassword)
        sendJson(res, 200, {
          sessions: deps.sessionsDir ? await listSessions(deps.sessionsDir) : [],
        })
      },
    },
    {
      method: 'GET',
      pattern: /^\/api\/sessions\/([^/]+)$/,
      handler: async (req, res, [id = '']) => {
        requireStudio(req, deps.studioPassword)
        const parsed = sessionIdSchema.safeParse(id)
        if (!parsed.success) throw new HttpError(400, 'invalid session id')
        const report = deps.sessionsDir
          ? await readSessionReport(deps.sessionsDir, parsed.data)
          : null
        if (!report) throw new HttpError(404, 'session not found')
        sendJson(res, 200, { id: parsed.data, report })
      },
    },
    {
      method: 'POST',
      pattern: /^\/api\/sessions$/,
      handler: async (req, res) => {
        requireStudio(req, deps.studioPassword)
        const parsed = createSessionBodySchema.safeParse(await readJsonBody(req))
        if (!parsed.success) throw new HttpError(400, 'invalid body')
        const { packSlug, setup } = parsed.data
        const pack = loadOr404(deps, packSlug)
        const { code, hostSecret } = await createSession(
          deps.tickets,
          pack,
          withKnownSpritePack(setup, deps.sprites),
        )
        const base = deps.joinBase()
        sendJson(res, 201, {
          code,
          hostSecret,
          joinUrl: joinUrlFor(base, code),
          loopbackOnly: base.loopbackOnly,
        })
      },
    },
    {
      // Drawn avatar faces (T5.5). The URL carries `?v=<drawn>` so a new face busts the cache.
      method: 'GET',
      pattern: /^\/api\/rooms\/([A-Z0-9]{4,8})\/faces\/([A-Za-z0-9_-]{1,64})\.svg$/,
      handler: (_req, res, [code = '', playerId = '']) => {
        const room = matchMaker.getLocalRoomById(code) as unknown as
          | { faceSvg?: (id: string) => string | null }
          | undefined
        const svg = room?.faceSvg?.(playerId)
        if (!svg) throw new HttpError(404, 'not found')
        res.writeHead(200, {
          'content-type': 'image/svg+xml; charset=utf-8',
          'cache-control': 'private, max-age=86400',
          'x-content-type-options': 'nosniff',
          'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'",
        })
        res.end(svg)
      },
    },
    {
      method: 'GET',
      pattern: /^\/packs\/([^/]+)\/slides\/([^/]+)$/,
      handler: (req, res, [slug = '', file = '']) => {
        const path = deps.packs.slidePath(slug, file)
        if (!path) throw new HttpError(404, 'not found')
        sendFile(req, res, path, 'public, max-age=3600')
      },
    },
    ...(deps.extraRoutes ?? []),
  ]

  return async (req: IncomingMessage, res: ServerResponse, next: () => void): Promise<void> => {
    const method = req.method ?? 'GET'
    let pathname: string
    try {
      pathname = new URL(req.url ?? '/', 'http://localhost').pathname
    } catch {
      sendJson(res, 400, { error: 'bad url' })
      return
    }
    if (isColyseusPath(pathname)) {
      next()
      return
    }

    try {
      let pathMatched = false
      for (const route of routes) {
        const m = route.pattern.exec(pathname)
        if (!m) continue
        pathMatched = true
        if (route.method !== method && !(route.method === 'GET' && method === 'HEAD')) continue
        await route.handler(req, res, m.slice(1).map(decodeSafe))
        return
      }
      if (pathMatched) throw new HttpError(405, 'method not allowed')
      if (pathname.startsWith('/api/') || pathname.startsWith('/packs/')) {
        throw new HttpError(404, 'not found')
      }
      if (
        (method === 'GET' || method === 'HEAD') &&
        serveSpa(req, res, deps.webDistDir, pathname)
      ) {
        return
      }
      throw new HttpError(404, 'not found')
    } catch (e) {
      if (res.headersSent) {
        res.destroy()
        return
      }
      if (e instanceof HttpError) {
        const headers: Record<string, string> =
          e.status === 401 ? { 'www-authenticate': 'Basic realm="Afterparty Studio"' } : {}
        // The body was not read to the end (refused early, too large, wrong type): do not
        // reuse the connection, so the rest of a big upload is not read.
        if (!req.complete || e.status === 413 || e.status === 415) headers.connection = 'close'
        sendJson(res, e.status, { error: e.message }, headers)
        return
      }
      deps.log.error('http handler failed', { path: pathname, error: String(e) })
      sendJson(res, 500, { error: 'internal error' })
    }
  }
}

function decodeSafe(s: string | undefined): string {
  try {
    return decodeURIComponent(s ?? '')
  } catch {
    return ''
  }
}

function loadOr404(deps: HttpDeps, slug: string) {
  try {
    const pack = deps.packs.get(slug)
    if (!pack) throw new HttpError(404, 'pack not found')
    return pack
  } catch (e) {
    if (e instanceof PackLoadError)
      throw new HttpError(422, `pack is invalid: ${e.issues.length} error(s)`)
    throw e
  }
}
