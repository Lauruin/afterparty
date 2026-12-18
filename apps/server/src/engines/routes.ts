import type { IncomingMessage } from 'node:http'
import type { z } from 'zod'
import { HttpError, type Route, readJsonBody, requireStudio, sendJson } from '../http-util.ts'
import type { Logger } from '../log.ts'
import { createRateLimiter, type RateLimit } from '../rate-limit.ts'
import { type ProbeInput, type ProbeOptions, type ProbeResult, probeEngine } from './probe.ts'
import {
  engineIdSchema,
  engineView,
  sameAddress,
  saveBodySchema,
  testBodySchema,
} from './schema.ts'
import { type EngineStore, EngineStoreError } from './store.ts'

export type EngineRoutesOptions = {
  store: EngineStore
  studioPassword: string | undefined
  log: Logger
  rateLimit?: RateLimit
  /** Injected in tests. */
  probe?: (input: ProbeInput, opts?: ProbeOptions) => Promise<ProbeResult>
}

const DEFAULT_LIMIT: RateLimit = { capacity: 20, perSecond: 0.5 }

/**
 * `/api/engines*` (T7.14, D93): saved external engines, Studio auth only. Keys come in with a
 * save or a test and never go out: views carry `hasKey`, nothing else.
 */
export function engineRoutes(opts: EngineRoutesOptions): Route[] {
  const limiter = createRateLimiter(opts.rateLimit ?? DEFAULT_LIMIT)
  const probe = opts.probe ?? probeEngine
  const studio = (req: IncomingMessage) => requireStudio(req, opts.studioPassword)
  const studioPost = (req: IncomingMessage) => {
    studio(req)
    if (!limiter.allow(req.socket.remoteAddress ?? '')) {
      throw new HttpError(429, 'too many requests, try again in a minute')
    }
  }
  const body = async <T>(req: IncomingMessage, schema: z.ZodType<T>): Promise<T> => {
    const parsed = schema.safeParse(await readJsonBody(req))
    if (!parsed.success) throw new HttpError(400, 'invalid body')
    return parsed.data
  }
  const views = () => opts.store.list().map(engineView)
  const guard = async <T>(fn: () => Promise<T>): Promise<T> => {
    try {
      return await fn()
    } catch (e) {
      if (e instanceof EngineStoreError) throw new HttpError(e.status, e.message)
      throw e
    }
  }

  return [
    {
      method: 'GET',
      pattern: /^\/api\/engines$/,
      handler: (req, res) => {
        studio(req)
        sendJson(res, 200, { engines: views() })
      },
    },
    {
      method: 'POST',
      pattern: /^\/api\/engines$/,
      handler: async (req, res) => {
        studioPost(req)
        const b = await body(req, saveBodySchema)
        const saved = await guard(() => opts.store.save(b))
        opts.log.info('engine saved', { id: saved.id, kind: saved.kind })
        sendJson(res, 200, { engine: engineView(saved), engines: views() })
      },
    },
    {
      method: 'POST',
      pattern: /^\/api\/engines\/test$/,
      handler: async (req, res) => {
        studioPost(req)
        const b = await body(req, testBodySchema)
        // A saved key is only sent to the address it was saved for (it never follows an edit).
        const saved = b.engineId ? opts.store.get(b.engineId) : undefined
        const reuse = saved && saved.kind === b.kind && sameAddress(saved.baseUrl, b.baseUrl)
        const apiKey =
          b.apiKey === undefined ? (reuse ? saved.apiKey : undefined) : b.apiKey || undefined
        const result = await probe({
          kind: b.kind,
          baseUrl: b.baseUrl,
          ...(b.model ? { model: b.model } : {}),
          ...(apiKey ? { apiKey } : {}),
        })
        sendJson(res, 200, result)
      },
    },
    {
      method: 'POST',
      pattern: /^\/api\/engines\/([^/]+)\/delete$/,
      handler: async (req, res, [id = '']) => {
        studioPost(req)
        const parsed = engineIdSchema.safeParse(id)
        if (!parsed.success) throw new HttpError(400, 'invalid engine id')
        if (!(await opts.store.remove(parsed.data))) throw new HttpError(404, 'engine not found')
        sendJson(res, 200, { engines: views() })
      },
    },
  ]
}
