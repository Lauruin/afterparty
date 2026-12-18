import { existsSync } from 'node:fs'
import type { IncomingMessage } from 'node:http'
import { join } from 'node:path'
import { SLUG_RE } from '@afterparty/pack-schema'
import { z } from 'zod'
import { engineEndpoint, engineIdSchema } from '../engines/schema.ts'
import type { EngineStore } from '../engines/store.ts'
import { HttpError, type Route, readJsonBody, requireStudio, sendJson } from '../http-util.ts'
import { createRateLimiter, type RateLimit } from '../rate-limit.ts'
import { VARIANTS } from './llama-release.ts'
import { type LocalAi, LocalAiBusy } from './manager.ts'
import { PRESET_IDS } from './presets.ts'

export const presetIdSchema = z.enum(PRESET_IDS)
export const activeBodySchema = z.strictObject({ presetId: presetIdSchema.nullable() })
export const runtimeBodySchema = z.strictObject({ variant: z.enum(VARIANTS) })
export const sampleBodySchema = z.strictObject({
  slug: z.string().regex(SLUG_RE),
  /** A saved external engine (T7.14); absent = the built-in model. */
  engineId: engineIdSchema.optional(),
})

const DEFAULT_LIMIT: RateLimit = { capacity: 20, perSecond: 0.5 }

/**
 * `/api/local-ai/*` (T7.10, D80). Every route needs the Studio auth; bodies are Zod-checked;
 * clients name presets by id and variants by name only, never URLs or paths.
 */
export function localAiRoutes(opts: {
  localAi: LocalAi
  studioPassword: string | undefined
  packsDir: string
  /** Saved external engines for "Test on my deck" (T7.14). */
  engines?: Pick<EngineStore, 'get'>
  rateLimit?: RateLimit
}): Route[] {
  const ai = opts.localAi
  const limiter = createRateLimiter(opts.rateLimit ?? DEFAULT_LIMIT)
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
  const preset = (id: string) => {
    const parsed = presetIdSchema.safeParse(id)
    if (!parsed.success) throw new HttpError(404, 'unknown model preset')
    return parsed.data
  }
  /** Runs an action and maps the manager's refusals to HTTP statuses. */
  const act = async <T>(fn: () => T | Promise<T>): Promise<T> => {
    try {
      return await fn()
    } catch (e) {
      if (e instanceof LocalAiBusy) throw new HttpError(e.status, e.message)
      throw e
    }
  }

  const post = (pattern: RegExp, handler: Route['handler']): Route => ({
    method: 'POST',
    pattern,
    handler: async (req, res, params) => {
      studioPost(req)
      await handler(req, res, params)
    },
  })
  const ok = (res: Parameters<Route['handler']>[1]) => sendJson(res, 200, ai.status())

  return [
    {
      method: 'GET',
      pattern: /^\/api\/local-ai$/,
      handler: (req, res) => {
        studio(req)
        ok(res)
      },
    },
    {
      method: 'GET',
      pattern: /^\/api\/local-ai\/hardware$/,
      handler: async (req, res) => {
        studio(req)
        sendJson(res, 200, await ai.hardware())
      },
    },
    {
      method: 'GET',
      pattern: /^\/api\/local-ai\/ollama$/,
      handler: async (req, res) => {
        studio(req)
        sendJson(res, 200, await ai.ollama())
      },
    },
    post(/^\/api\/local-ai\/models\/([^/]+)\/download$/, async (_req, res, [id = '']) => {
      const p = preset(id)
      await act(() => ai.downloadModel(p))
      ok(res)
    }),
    post(/^\/api\/local-ai\/models\/([^/]+)\/delete$/, async (_req, res, [id = '']) => {
      const p = preset(id)
      await act(() => ai.deleteModel(p))
      ok(res)
    }),
    post(/^\/api\/local-ai\/active$/, async (req, res) => {
      const b = await body(req, activeBodySchema)
      await act(() => ai.setActive(b.presetId))
      ok(res)
    }),
    post(/^\/api\/local-ai\/runtime\/download$/, async (req, res) => {
      const b = await body(req, runtimeBodySchema)
      await act(() => ai.downloadRuntime(b.variant))
      ok(res)
    }),
    post(/^\/api\/local-ai\/download\/cancel$/, async (_req, res) => {
      if (!ai.cancelDownload()) throw new HttpError(409, 'no download is running')
      ok(res)
    }),
    post(/^\/api\/local-ai\/runtime\/start$/, async (_req, res) => {
      // Starting can take minutes (model load): answer at once, the page polls the status.
      await act(() => ai.start())
      ok(res)
    }),
    post(/^\/api\/local-ai\/runtime\/stop$/, async (_req, res) => {
      await act(() => ai.stop())
      ok(res)
    }),
    post(/^\/api\/local-ai\/test$/, async (req, res) => {
      const b = await body(req, sampleBodySchema)
      if (!existsSync(join(opts.packsDir, b.slug, 'pack.json'))) {
        throw new HttpError(404, 'pack not found')
      }
      const saved = b.engineId ? opts.engines?.get(b.engineId) : undefined
      if (b.engineId && !saved) throw new HttpError(404, 'saved engine not found')
      const engine = saved ? { name: saved.name, ...engineEndpoint(saved) } : undefined
      await act(() => ai.startSample(b.slug, engine))
      ok(res)
    }),
    post(/^\/api\/local-ai\/test\/cancel$/, async (_req, res) => {
      if (!ai.cancelSample()) throw new HttpError(409, 'no test is running')
      ok(res)
    }),
  ]
}
