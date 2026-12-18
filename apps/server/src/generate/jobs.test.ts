import { describe, expect, it } from 'vitest'
import { silentLog, waitFor } from '../test-helpers.ts'
import { JobFailed } from './errors.ts'
import { createJobQueue, type JobContext, type JobResult } from './jobs.ts'

const RESULT: JobResult = {
  phase: 'ingest',
  pageCount: 3,
  sourceFile: 'a.pdf',
  warnings: [],
}

/** A job that runs until the test resolves or rejects it. */
function gate() {
  let ctx: JobContext | null = null
  let resolve!: (r: JobResult) => void
  let reject!: (e: unknown) => void
  const work = (c: JobContext) =>
    new Promise<JobResult>((res, rej) => {
      ctx = c
      resolve = res
      reject = rej
    })
  return {
    work,
    resolve: (r = RESULT) => resolve(r),
    reject: (e: unknown) => reject(e),
    ctx: () => ctx,
  }
}

describe('createJobQueue', () => {
  it('runs one job at a time in order and reports progress', async () => {
    const q = createJobQueue({ log: silentLog })
    const a = gate()
    const b = gate()
    const ja = q.enqueue({ kind: 'ingest', slug: 'a', work: a.work })
    const jb = q.enqueue({ kind: 'ingest', slug: 'b', work: b.work })
    expect(q.get(ja.id)?.state).toBe('running')
    expect(q.get(jb.id)?.state).toBe('queued')
    expect(q.busy('a') && q.busy('b')).toBe(true)
    a.ctx()?.progress({ phase: 'ingest', page: 2, pages: 3 })
    expect(q.get(ja.id)?.progress).toEqual({ phase: 'ingest', page: 2, pages: 3 })
    a.resolve()
    await waitFor(() => q.get(jb.id)?.state === 'running')
    expect(q.get(ja.id)).toMatchObject({ state: 'done', result: RESULT })
    expect(q.busy('a')).toBe(false)
    b.resolve()
    await waitFor(() => q.get(jb.id)?.state === 'done')
    expect(q.list().map((j) => j.slug)).toEqual(['b', 'a'])
  })

  it('cancels queued jobs at once and running jobs through the signal', async () => {
    const q = createJobQueue({ log: silentLog })
    const a = gate()
    const cleaned: string[] = []
    const ja = q.enqueue({
      kind: 'generate',
      slug: 'a',
      work: a.work,
      cleanup: async () => void cleaned.push('a'),
    })
    const jb = q.enqueue({
      kind: 'generate',
      slug: 'b',
      work: gate().work,
      cleanup: async () => void cleaned.push('b'),
    })
    expect(await q.cancel(jb.id)).toMatchObject({ ok: true, job: { state: 'cancelled' } })
    expect(cleaned).toEqual(['b'])
    expect(await q.cancel(ja.id)).toMatchObject({ ok: true, job: { state: 'cancelling' } })
    expect(a.ctx()?.signal.aborted).toBe(true)
    a.reject(new Error('aborted'))
    await waitFor(() => q.get(ja.id)?.state === 'cancelled')
    expect(cleaned).toEqual(['b', 'a'])
    expect(await q.cancel(ja.id)).toEqual({ ok: false, reason: 'finished' })
    expect(await q.cancel('nope')).toEqual({ ok: false, reason: 'not-found' })
  })

  it('keeps safe errors and hides unexpected ones', async () => {
    const errors: unknown[] = []
    const log = {
      ...silentLog,
      error: (_m: string, d?: Record<string, unknown>) => void errors.push(d),
    }
    const q = createJobQueue({ log })
    const a = gate()
    const ja = q.enqueue({ kind: 'generate', slug: 'a', work: a.work })
    a.reject(new JobFailed({ code: 'auth', message: 'HTTP 401' }))
    await waitFor(() => q.get(ja.id)?.state === 'failed')
    expect(q.get(ja.id)?.error).toEqual({ code: 'auth', message: 'HTTP 401' })

    const b = gate()
    const jb = q.enqueue({ kind: 'generate', slug: 'b', work: b.work })
    b.reject(new Error('secret sk-ant-123456789 in a stack'))
    await waitFor(() => q.get(jb.id)?.state === 'failed')
    expect(q.get(jb.id)?.error?.code).toBe('internal')
    expect(JSON.stringify([q.list(), errors])).not.toContain('sk-ant')
  })

  it('keeps only the newest finished jobs', async () => {
    const q = createJobQueue({ log: silentLog, keepFinished: 2 })
    for (const slug of ['a', 'b', 'c']) {
      const j = q.enqueue({ kind: 'ingest', slug, work: async () => RESULT })
      await waitFor(() => q.get(j.id)?.state === 'done')
    }
    expect(q.list().map((j) => j.slug)).toEqual(['c', 'b'])
  })

  it('close() cancels everything', async () => {
    const q = createJobQueue({ log: silentLog })
    const a = gate()
    const ja = q.enqueue({
      kind: 'ingest',
      slug: 'a',
      work: (c) => {
        c.signal.addEventListener('abort', () => a.reject(new Error('x')))
        return a.work(c)
      },
    })
    const jb = q.enqueue({ kind: 'ingest', slug: 'b', work: gate().work })
    await q.close()
    expect(q.get(ja.id)?.state).toBe('cancelled')
    expect(q.get(jb.id)?.state).toBe('cancelled')
  })
})
