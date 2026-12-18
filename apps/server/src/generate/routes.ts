import { existsSync } from 'node:fs'
import { mkdtemp, rename, rm } from 'node:fs/promises'
import type { IncomingMessage } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { GeneratorInputError, generatePack, readIngest } from '@afterparty/generator'
import type { EngineView } from '../engines/schema.ts'
import { HttpError, type Route, readJsonBody, requireStudio, sendJson } from '../http-util.ts'
import type { Logger } from '../log.ts'
import { createRateLimiter, type RateLimit } from '../rate-limit.ts'
import { listDecks } from './decks.ts'
import { ingestDeck } from './ingest-deck.ts'
import { createJobQueue, type JobQueue } from './jobs.ts'
import { jobIdSchema, startBodySchema } from './requests.ts'
import {
  createProvider,
  ENGINE_MISSING,
  type EngineLookup,
  generateWork,
  type IngestFn,
  ingestWork,
  MANAGED_MISSING,
  type ManagedModel,
  type RunnerDeps,
} from './runners.ts'
import {
  MAX_UPLOAD_BYTES,
  receiveDeck,
  safeSourceName,
  uploadQuerySchema,
  uploadSlug,
} from './upload.ts'

export type GenerationOptions = {
  packsDir: string
  studioPassword: string | undefined
  log: Logger
  /** POST requests per client address (upload, start, cancel). Default 10, refill 1 per 5 s. */
  rateLimit?: RateLimit
  maxUploadBytes?: number
  /** Injected in tests (fake ingest, fake generator or provider). */
  ingest?: IngestFn
  generate?: RunnerDeps['generate']
  createProvider?: RunnerDeps['createProvider']
  /** The built-in llama-server (T7.10); the Studio shows the option as "not set up" without it. */
  managed?: ManagedModel
  /** Saved external engines (T7.14, D93): looked up by id when a job starts and when it runs. */
  engines?: EngineLookup
  /** Saved engines as the Studio may see them (no keys), listed next to the jobs. */
  engineList?: () => EngineView[]
  /** Whether `managed` can run now (a model is selected and downloaded, llama-server found). */
  managedAvailable?: () => boolean
  /** "Test on my deck" uses the local model right now; a managed job is refused meanwhile (D88). */
  managedTestRunning?: () => boolean
}

export type Generation = { routes: Route[]; queue: JobQueue }

const DEFAULT_LIMIT: RateLimit = { capacity: 10, perSecond: 0.2 }

/**
 * Studio pack generation (T7.1 part 2, D86): upload + ingest a deck, then generate or regenerate
 * its pack with a cloud or local model, one job at a time. All routes need the Studio auth.
 */
export function createGeneration(opts: GenerationOptions): Generation {
  const queue = createJobQueue({ log: opts.log })
  const limiter = createRateLimiter(opts.rateLimit ?? DEFAULT_LIMIT)
  const maxUploadBytes = opts.maxUploadBytes ?? MAX_UPLOAD_BYTES
  const deps: RunnerDeps = {
    packsDir: opts.packsDir,
    ingest: opts.ingest ?? ingestDeck,
    generate: opts.generate ?? generatePack,
    createProvider: opts.createProvider ?? createProvider,
    managed: opts.managed,
    engines: opts.engines,
  }

  const studioPost = (req: IncomingMessage) => {
    requireStudio(req, opts.studioPassword)
    if (!limiter.allow(req.socket.remoteAddress ?? '')) {
      throw new HttpError(429, 'too many requests, try again in a minute')
    }
  }
  const managedReady = () => opts.managed !== undefined && (opts.managedAvailable?.() ?? true)
  const packExists = (slug: string) => existsSync(join(opts.packsDir, slug, 'pack.json'))
  const assertFree = (slug: string) => {
    if (queue.busy(slug))
      throw new HttpError(409, `a job for "${slug}" is already waiting or running`)
  }

  const routes: Route[] = [
    {
      // Polled by the Studio while a job runs.
      method: 'GET',
      pattern: /^\/api\/generate$/,
      handler: (req, res) => {
        requireStudio(req, opts.studioPassword)
        sendJson(res, 200, {
          jobs: queue.list(),
          managed: { available: managedReady() },
          engines: opts.engineList?.() ?? [],
          maxUploadBytes,
        })
      },
    },
    {
      method: 'GET',
      pattern: /^\/api\/generate\/decks$/,
      handler: (req, res) => {
        requireStudio(req, opts.studioPassword)
        sendJson(res, 200, { decks: listDecks(opts.packsDir) })
      },
    },
    {
      // Raw file body; `?name=<file name>&slug=<optional slug>`.
      method: 'POST',
      pattern: /^\/api\/generate\/upload$/,
      handler: async (req, res) => {
        studioPost(req)
        // A custom type needs a CORS preflight, so a cross-site form cannot send a deck.
        const type = (req.headers['content-type'] ?? '').toLowerCase()
        if (!type.startsWith('application/octet-stream')) {
          throw new HttpError(415, 'expected application/octet-stream')
        }
        const url = new URL(req.url ?? '/', 'http://localhost')
        const q = uploadQuerySchema.safeParse(Object.fromEntries(url.searchParams))
        if (!q.success) throw new HttpError(400, 'invalid query')
        const slug = uploadSlug(q.data)
        if (packExists(slug)) {
          throw new HttpError(
            409,
            `a pack named "${slug}" exists already: pick another name or regenerate it`,
          )
        }
        assertFree(slug)
        const dir = await mkdtemp(join(tmpdir(), 'afterparty-upload-'))
        const cleanup = () => rm(dir, { recursive: true, force: true })
        let file: string
        let kind: 'pdf' | 'pptx'
        try {
          const raw = join(dir, 'upload.bin')
          kind = (await receiveDeck(req, raw, maxUploadBytes)).kind
          file = join(dir, safeSourceName(q.data.name, kind))
          await rename(raw, file)
          assertFree(slug) // a second upload of the same name may have finished meanwhile
        } catch (e) {
          await cleanup()
          throw e
        }
        const job = queue.enqueue({
          kind: 'ingest',
          slug,
          work: ingestWork(deps, { file, kind, slug }),
          cleanup,
        })
        sendJson(res, 202, { job })
      },
    },
    {
      method: 'POST',
      pattern: /^\/api\/generate\/jobs$/,
      handler: async (req, res) => {
        studioPost(req)
        const parsed = startBodySchema.safeParse(await readJsonBody(req))
        if (!parsed.success) throw new HttpError(400, 'invalid body')
        const body = parsed.data
        let pageCount: number
        try {
          pageCount = readIngest(join(opts.packsDir, body.slug)).pageCount
        } catch (e) {
          if (e instanceof GeneratorInputError)
            throw new HttpError(404, 'no uploaded deck with this name')
          throw e
        }
        if (body.slides?.some((s) => s > pageCount)) {
          throw new HttpError(400, `slides must be between 1 and ${pageCount}`)
        }
        if (body.provider.kind === 'managed' && !managedReady()) {
          throw new HttpError(400, MANAGED_MISSING.message)
        }
        if (body.provider.kind === 'managed' && opts.managedTestRunning?.()) {
          throw new HttpError(
            409,
            '"Test on my deck" is using the local model (Studio → Local AI): wait for it or cancel it',
          )
        }
        let engineModel: string | null = null
        if (body.provider.kind === 'engine') {
          const engine = opts.engines?.(body.provider.engineId)
          if (!engine) throw new HttpError(404, ENGINE_MISSING.message)
          engineModel = engine.model
        }
        assertFree(body.slug)
        const p = body.provider
        const job = queue.enqueue({
          kind: 'generate',
          slug: body.slug,
          provider: {
            kind: p.kind,
            model: p.kind === 'engine' ? engineModel : 'model' in p ? (p.model ?? null) : null,
          },
          work: generateWork(deps, body),
        })
        sendJson(res, 202, { job })
      },
    },
    {
      method: 'POST',
      pattern: /^\/api\/generate\/jobs\/([^/]+)\/cancel$/,
      handler: async (req, res, [id = '']) => {
        studioPost(req)
        const parsed = jobIdSchema.safeParse(id)
        if (!parsed.success) throw new HttpError(400, 'invalid job id')
        const out = await queue.cancel(parsed.data)
        if (!out.ok && out.reason === 'not-found') throw new HttpError(404, 'job not found')
        if (!out.ok) throw new HttpError(409, 'job has already ended')
        sendJson(res, 200, { job: out.job })
      },
    },
  ]
  return { routes, queue }
}
