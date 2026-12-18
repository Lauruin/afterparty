import { randomBytes } from 'node:crypto'
import type { GenerateStep } from '@afterparty/generator'
import type { Logger } from '../log.ts'
import { type JobError, JobFailed } from './errors.ts'
import type { ProviderKind } from './requests.ts'

export type JobKind = 'ingest' | 'generate'
export type JobState = 'queued' | 'running' | 'cancelling' | 'done' | 'failed' | 'cancelled'

export type IngestProgress = { phase: 'ingest'; page: number; pages: number }
export type GenerateProgress = {
  phase: 'generate'
  step: GenerateStep
  /** 1-based batch of the current step, 0 = whole deck (plan, write). */
  batch: number
  batches: number
  batchesDone: number
  /** Items kept so far. */
  items: number
  inputTokens: number
  outputTokens: number
}
export type JobProgress = IngestProgress | GenerateProgress

export type JobResult =
  | { phase: 'ingest'; pageCount: number; sourceFile: string; warnings: string[] }
  | {
      phase: 'generate'
      items: number
      dropped: number
      /** Validator result of the written pack. */
      errors: number
      warnings: number
      inputTokens: number
      outputTokens: number
    }

/** What the Studio sees of a job. Never holds a key or a request body. */
export type JobView = {
  id: string
  kind: JobKind
  slug: string
  state: JobState
  provider: { kind: ProviderKind; model: string | null } | null
  progress: JobProgress | null
  result: JobResult | null
  error: JobError | null
  createdAt: string
  startedAt: string | null
  finishedAt: string | null
}

export type JobContext = { signal: AbortSignal; progress: (p: JobProgress) => void }
export type JobWork = (ctx: JobContext) => Promise<JobResult>

export type JobSpec = {
  kind: JobKind
  slug: string
  provider?: JobView['provider']
  /** The work; the only place a job's key lives (in its closure). Dropped when the job ends. */
  work: JobWork
  /** Runs once when the job ends in any way, also when it is cancelled before it starts. */
  cleanup?: () => Promise<void>
}

type Entry = {
  view: JobView
  work: JobWork | null
  cleanup: (() => Promise<void>) | null
  controller: AbortController
}

const ACTIVE: readonly JobState[] = ['queued', 'running', 'cancelling']
export const isActive = (s: JobState) => ACTIVE.includes(s)

export type CancelOutcome =
  { ok: true; job: JobView } | { ok: false; reason: 'not-found' | 'finished' }

/**
 * One generation job at a time, the rest wait in order (ingest and generation share the queue:
 * both are heavy on CPU or on the model). In memory only: a server restart forgets the jobs, the
 * generator's step cache keeps the finished work for a resume.
 */
export function createJobQueue(opts: { log: Logger; now?: () => Date; keepFinished?: number }) {
  const now = opts.now ?? (() => new Date())
  const keepFinished = opts.keepFinished ?? 10
  const entries: Entry[] = []
  let running: Entry | null = null
  let idle: Promise<void> = Promise.resolve()

  const copy = (e: Entry): JobView => structuredClone(e.view)

  function prune() {
    const finished = entries.filter((e) => !isActive(e.view.state))
    for (const old of finished.slice(0, Math.max(0, finished.length - keepFinished))) {
      entries.splice(entries.indexOf(old), 1)
    }
  }

  async function finish(e: Entry, state: 'done' | 'failed' | 'cancelled') {
    e.view.state = state
    e.view.finishedAt = now().toISOString()
    e.work = null
    const cleanup = e.cleanup
    e.cleanup = null
    try {
      await cleanup?.()
    } catch (err) {
      opts.log.warn('generation job cleanup failed', { id: e.view.id, error: String(err) })
    }
    prune()
  }

  async function run(e: Entry) {
    const work = e.work
    if (!work) return
    e.view.state = 'running'
    e.view.startedAt = now().toISOString()
    const { id, kind, slug, provider } = e.view
    opts.log.info('generation job started', { id, kind, slug, provider: provider?.kind })
    try {
      const result = await work({
        signal: e.controller.signal,
        progress: (p) => {
          e.view.progress = p
        },
      })
      e.view.result = result
      await finish(e, 'done')
      opts.log.info('generation job done', { id })
    } catch (err) {
      if (e.controller.signal.aborted) {
        await finish(e, 'cancelled')
        opts.log.info('generation job cancelled', { id })
        return
      }
      // Work functions wrap their failures (keys scrubbed); anything else is a bug: name only.
      e.view.error =
        err instanceof JobFailed
          ? err.error
          : { code: 'internal', message: 'internal error (see the server log)' }
      if (!(err instanceof JobFailed)) {
        opts.log.error('generation job crashed', {
          id,
          error: err instanceof Error ? err.name : typeof err,
        })
      }
      await finish(e, 'failed')
      opts.log.warn('generation job failed', {
        id,
        code: e.view.error.code,
        message: e.view.error.message,
      })
    }
  }

  function pump() {
    if (running) return
    const next = entries.find((e) => e.view.state === 'queued')
    if (!next) return
    running = next
    idle = run(next).finally(() => {
      running = null
      pump()
    })
  }

  return {
    enqueue(spec: JobSpec): JobView {
      const entry: Entry = {
        view: {
          id: randomBytes(9).toString('base64url'),
          kind: spec.kind,
          slug: spec.slug,
          state: 'queued',
          provider: spec.provider ?? null,
          progress: null,
          result: null,
          error: null,
          createdAt: now().toISOString(),
          startedAt: null,
          finishedAt: null,
        },
        work: spec.work,
        cleanup: spec.cleanup ?? null,
        controller: new AbortController(),
      }
      entries.push(entry)
      const view = copy(entry)
      pump()
      return view
    },

    /** Queued: removed at once. Running: aborted (`cancelling` until the work stops). */
    async cancel(id: string): Promise<CancelOutcome> {
      const e = entries.find((x) => x.view.id === id)
      if (!e) return { ok: false, reason: 'not-found' }
      if (!isActive(e.view.state)) return { ok: false, reason: 'finished' }
      if (e.view.state === 'queued') {
        await finish(e, 'cancelled')
        opts.log.info('generation job cancelled', { id })
      } else if (e.view.state === 'running') {
        e.view.state = 'cancelling'
        e.controller.abort()
      }
      return { ok: true, job: copy(e) }
    },

    /** Newest first. */
    list(): JobView[] {
      return entries.map(copy).reverse()
    },

    get(id: string): JobView | null {
      const e = entries.find((x) => x.view.id === id)
      return e ? copy(e) : null
    },

    /** A queued or running job works on this pack folder. */
    busy(slug: string): boolean {
      return entries.some((e) => e.view.slug === slug && isActive(e.view.state))
    },

    /** A queued or running job matches (e.g. one that uses the built-in local model). */
    someActive(match: (job: JobView) => boolean): boolean {
      return entries.some((e) => isActive(e.view.state) && match(e.view))
    },

    /** Resolves when the running job (if any) has ended; for tests and shutdown. */
    whenIdle(): Promise<void> {
      return idle
    },

    /** Cancels everything (server shutdown). */
    async close(): Promise<void> {
      for (const e of [...entries]) if (isActive(e.view.state)) await this.cancel(e.view.id)
      await idle
    },
  }
}

export type JobQueue = ReturnType<typeof createJobQueue>
