import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { GenerateOptions, GenerateResult, Provider } from '@afterparty/generator'
import { ProviderError } from '@afterparty/generator'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Logger } from '../log.ts'
import { type RunningServer, startServer } from '../server.ts'
import { EXAMPLE_PACK_DIR, tempContentDir, testConfig } from '../test-helpers.ts'
import type { JobView } from './jobs.ts'
import type { ResolvedProvider } from './runners.ts'

const KEY = 'sk-ant-api03-SECRET-0123456789abcdef'
const PASSWORD = 'open sesame'
const PDF = Buffer.from('%PDF-1.7\n% fake deck for tests\n')

/** Every log call, to prove the key never reaches a log line. */
const logged: string[] = []
const recordingLog: Logger = {
  debug: (m, d) => void logged.push(`${m} ${JSON.stringify(d ?? {})}`),
  info: (m, d) => void logged.push(`${m} ${JSON.stringify(d ?? {})}`),
  warn: (m, d) => void logged.push(`${m} ${JSON.stringify(d ?? {})}`),
  error: (m, d) => void logged.push(`${m} ${JSON.stringify(d ?? {})}`),
}

/** Provider configs the server built, and what the fake provider should do. */
const built: ResolvedProvider[] = []
let providerFails: Error | null = null
/** While set, the fake generator waits here after its first batch (to test cancel and the queue). */
let hold: Promise<void> | null = null

function fakeProvider(p: ResolvedProvider): Provider {
  built.push(p)
  return {
    id: p.kind,
    model: p.model ?? 'claude-default',
    complete: async () => {
      if (providerFails) throw providerFails
      return {
        text: '{}',
        usage: { inputTokens: 1, outputTokens: 1, cacheReadTokens: 0 },
        model: 'm',
        truncated: false,
      }
    },
  }
}

/** Stands in for `generatePack`: asks the provider once, reports progress, writes the example pack. */
async function fakeGenerate(o: GenerateOptions): Promise<GenerateResult> {
  const usage = { inputTokens: 10, outputTokens: 2, cacheReadTokens: 0 }
  o.onProgress?.({ type: 'step', step: 'plan', batch: 0, batches: 0, slides: [], usage })
  await o.provider.complete({ system: 's', user: [], schemaName: 'x', schema: {} })
  o.onProgress?.({ type: 'step', step: 'draft', batch: 1, batches: 2, slides: [1], usage })
  o.onProgress?.({
    type: 'batch',
    batch: 1,
    batches: 2,
    slides: [1],
    kept: 3,
    dropped: 0,
    cached: false,
    usage,
  })
  if (hold) {
    await Promise.race([
      hold,
      new Promise((_, reject) =>
        o.signal?.addEventListener('abort', () => reject(new Error('aborted'))),
      ),
    ])
  }
  const pack = JSON.parse(readFileSync(join(EXAMPLE_PACK_DIR, 'pack.json'), 'utf8'))
  pack.meta.slug = 'gen-test'
  pack.meta.generator = {
    by: 'api',
    guideVersion: 1,
    instructions: o.instructions,
    slides: o.slides,
  }
  writeFileSync(join(o.packDir, 'pack.json'), JSON.stringify(pack))
  cpSync(join(EXAMPLE_PACK_DIR, 'items'), join(o.packDir, 'items'), { recursive: true })
  o.onProgress?.({ type: 'done', items: 3, dropped: 0, usage })
  return {
    items: [],
    dropped: [],
    findings: [],
    usage,
    validation: { errors: [], warnings: [] },
    cacheDir: null,
  } as unknown as GenerateResult
}

let server: RunningServer
let base: string
let contentDir: string

beforeAll(async () => {
  contentDir = tempContentDir()
  server = await startServer(testConfig({ contentDir, studioPassword: PASSWORD }), {
    log: recordingLog,
    handleSignals: false,
    generation: {
      maxUploadBytes: 4096,
      rateLimit: { capacity: 1000, perSecond: 100 },
      createProvider: fakeProvider,
      generate: fakeGenerate,
      // Fake ingest: the example deck's ingest.json and slides stand in for any upload.
      ingest: async ({ outDir, log, file }) => {
        mkdirSync(outDir, { recursive: true })
        cpSync(join(EXAMPLE_PACK_DIR, 'ingest.json'), join(outDir, 'ingest.json'))
        log('page 1/2: 3 blocks')
        return {
          pageCount: 2,
          sourceFile: file.split('/').pop() ?? '',
          warnings: ['OCR skipped: no network'],
        }
      },
    },
  })
  base = `http://127.0.0.1:${server.port}`
})

afterAll(async () => {
  await server.shutdown()
})

const proxied = { 'x-forwarded-for': '203.0.113.7' }
const auth = {
  ...proxied,
  authorization: `Basic ${Buffer.from(`s:${PASSWORD}`).toString('base64')}`,
}

const upload = (query: string, body: Buffer = PDF, headers: Record<string, string> = {}) =>
  fetch(`${base}/api/generate/upload?${query}`, {
    method: 'POST',
    headers: { 'content-type': 'application/octet-stream', ...headers },
    body,
  })
const start = (body: unknown, headers: Record<string, string> = {}) =>
  fetch(`${base}/api/generate/jobs`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  })
const jobs = async () =>
  ((await (await fetch(`${base}/api/generate`)).json()) as { jobs: JobView[] }).jobs
const job = async (id: string) => (await jobs()).find((j) => j.id === id)
const settle = async (id: string) => {
  let last: JobView | undefined
  const start = Date.now()
  while (Date.now() - start < 3000) {
    last = await job(id)
    if (last && ['done', 'failed', 'cancelled'].includes(last.state)) return last
    await new Promise((r) => setTimeout(r, 10))
  }
  throw new Error(`job ${id} did not finish: ${JSON.stringify(last)}`)
}
const anthropic = { kind: 'anthropic', apiKey: KEY }

describe('Studio generation routes', () => {
  it('need the Studio auth', async () => {
    expect((await fetch(`${base}/api/generate`, { headers: proxied })).status).toBe(401)
    expect((await fetch(`${base}/api/generate/decks`, { headers: proxied })).status).toBe(401)
    expect((await upload('name=a.pdf', PDF, proxied)).status).toBe(401)
    expect((await start({ slug: 'bike-gears', provider: anthropic }, proxied)).status).toBe(401)
    const cancel = await fetch(`${base}/api/generate/jobs/AAAAAAAAAAAA/cancel`, {
      method: 'POST',
      headers: proxied,
    })
    expect(cancel.status).toBe(401)
    expect((await fetch(`${base}/api/generate`, { headers: auth })).status).toBe(200)
  })

  it('refuses bad uploads: size, type, query, existing packs', async () => {
    expect((await upload('name=big.pdf', Buffer.concat([PDF, Buffer.alloc(5000)]))).status).toBe(
      413,
    )
    expect((await upload('name=x.pdf', Buffer.from('<html>not a deck</html>'))).status).toBe(415)
    expect((await upload('name=x.pdf', Buffer.from('%P'))).status).toBe(415)
    // A cross-site form can only send text/plain or form types: refused before reading.
    expect((await upload('name=x.pdf', PDF, { 'content-type': 'text/plain' })).status).toBe(415)
    expect((await upload('name=x.pdf&slug=..%2F..%2Fetc')).status).toBe(400)
    expect((await upload('slug=x')).status).toBe(400)
    expect((await upload('name=x.pdf&evil=1')).status).toBe(400)
    expect((await upload('name=Bike%20Gears.pdf')).status).toBe(409)
    expect(existsSync(join(contentDir, 'packs', 'x'))).toBe(false)
  })

  it('uploads a deck (path-safe), ingests it as a job and lists it as a draft', async () => {
    const res = await upload(`name=${encodeURIComponent('../../Gen Test.pdf')}`)
    expect(res.status).toBe(202)
    const { job: queued } = (await res.json()) as { job: JobView }
    expect(queued).toMatchObject({ kind: 'ingest', slug: 'gen-test' })
    const done = await settle(queued.id)
    expect(done).toMatchObject({
      state: 'done',
      progress: { phase: 'ingest', page: 1, pages: 2 },
      result: {
        phase: 'ingest',
        pageCount: 2,
        sourceFile: 'Gen Test.pdf',
        warnings: ['OCR skipped: no network'],
      },
    })
    expect(existsSync(join(contentDir, 'packs', 'gen-test', 'ingest.json'))).toBe(true)
    const decks = await (await fetch(`${base}/api/generate/decks`)).json()
    expect(decks).toEqual({
      decks: [{ slug: 'gen-test', sourceFile: expect.any(String), pageCount: expect.any(Number) }],
    })
  })

  it('validates the start body', async () => {
    expect((await start({ slug: 'gen-test' })).status).toBe(400)
    expect(
      (await start({ slug: 'gen-test', provider: { kind: 'anthropic', apiKey: 'x' } })).status,
    ).toBe(400)
    expect((await start({ slug: 'nothing-here', provider: anthropic })).status).toBe(404)
    expect((await start({ slug: 'gen-test', slides: [999], provider: anthropic })).status).toBe(400)
    const managed = await start({ slug: 'gen-test', provider: { kind: 'managed' } })
    expect(managed.status).toBe(400)
    expect(JSON.stringify(await managed.json())).toMatch(/not set up/)
    const bad = await start({
      slug: 'gen-test',
      provider: { kind: 'anthropic', apiKey: KEY, x: 1 },
    })
    expect(bad.status).toBe(400)
    expect(await bad.text()).not.toContain(KEY)
  })

  it('generates with the key held only by the job: progress, result, pack listed, key never echoed or logged', async () => {
    const res = await start({
      slug: 'gen-test',
      instructions: 'Audience: first-year students',
      slides: [1, 2],
      provider: { ...anthropic, model: 'claude-sonnet-5-5' },
    })
    expect(res.status).toBe(202)
    const text = await res.text()
    expect(text).not.toContain(KEY)
    const { job: queued } = JSON.parse(text) as { job: JobView }
    expect(queued.provider).toEqual({ kind: 'anthropic', model: 'claude-sonnet-5-5' })
    const done = await settle(queued.id)
    expect(done).toMatchObject({
      state: 'done',
      progress: { phase: 'generate', step: 'write', batchesDone: 2, items: 3 },
      result: { phase: 'generate', items: 0, errors: 0 },
    })
    expect(built.at(-1)).toEqual({ kind: 'anthropic', apiKey: KEY, model: 'claude-sonnet-5-5' })
    const packs = (await (await fetch(`${base}/api/packs`)).json()) as { packs: { slug: string }[] }
    expect(packs.packs.map((p) => p.slug)).toContain('gen-test')
    const pack = JSON.parse(
      readFileSync(join(contentDir, 'packs', 'gen-test', 'pack.json'), 'utf8'),
    )
    expect(pack.meta.generator).toMatchObject({
      instructions: 'Audience: first-year students',
      slides: [1, 2],
    })
    // Uploading over a generated pack is refused; regenerating it is a new job.
    expect((await upload('name=gen-test.pdf')).status).toBe(409)
    expect(JSON.stringify(await jobs())).not.toContain(KEY)
    expect(logged.join('\n')).not.toContain(KEY)
    expect(logged.join('\n')).toMatch(/generation job done/)
  })

  it('regenerates an existing pack and keeps overrides.json', async () => {
    const overrides = join(contentDir, 'packs', 'gen-test', 'overrides.json')
    writeFileSync(overrides, '{"items":{}}')
    const res = await start({
      slug: 'gen-test',
      provider: { kind: 'ollama', baseUrl: 'http://localhost:11434', model: 'qwen3-vl:8b' },
    })
    expect(res.status).toBe(202)
    const { job: queued } = (await res.json()) as { job: JobView }
    expect((await settle(queued.id)).state).toBe('done')
    expect(built.at(-1)).toEqual({
      kind: 'openai',
      baseUrl: 'http://localhost:11434/v1',
      model: 'qwen3-vl:8b',
    })
    expect(readFileSync(overrides, 'utf8')).toBe('{"items":{}}')
  })

  it('shows provider failures with the key scrubbed', async () => {
    providerFails = new ProviderError('http', `HTTP 401: invalid x-api-key ${KEY}`, 401)
    try {
      const { job: queued } = (await (
        await start({ slug: 'gen-test', provider: anthropic })
      ).json()) as { job: JobView }
      const failed = await settle(queued.id)
      expect(failed.state).toBe('failed')
      expect(failed.error?.code).toBe('auth')
      expect(failed.error?.message).toContain('[redacted]')
      expect(JSON.stringify(await jobs())).not.toContain(KEY)
      expect(logged.join('\n')).not.toContain(KEY)
    } finally {
      providerFails = null
    }
  })

  it('queues one job per pack, cancels running and queued jobs', async () => {
    let release!: () => void
    hold = new Promise((r) => {
      release = r
    })
    try {
      const a = (
        (await (await start({ slug: 'gen-test', provider: anthropic })).json()) as { job: JobView }
      ).job
      expect((await start({ slug: 'gen-test', provider: anthropic })).status).toBe(409)
      const b = ((await (await upload('name=second.pdf')).json()) as { job: JobView }).job
      expect((await job(b.id))?.state).toBe('queued')
      const post = (id: string) =>
        fetch(`${base}/api/generate/jobs/${id}/cancel`, { method: 'POST' })
      expect((await post('not-an-id')).status).toBe(400)
      expect((await post('AAAAAAAAAAAA')).status).toBe(404)
      const cb = await post(b.id)
      expect(cb.status).toBe(200)
      expect(((await cb.json()) as { job: JobView }).job.state).toBe('cancelled')
      // the running one: wait until it reports its first batch, then cancel
      const startT = Date.now()
      while ((await job(a.id))?.progress === null && Date.now() - startT < 2000)
        await new Promise((r) => setTimeout(r, 10))
      const ca = await post(a.id)
      expect(((await ca.json()) as { job: JobView }).job.state).toBe('cancelling')
      expect((await settle(a.id)).state).toBe('cancelled')
      expect((await post(a.id)).status).toBe(409)
      expect(existsSync(join(contentDir, 'packs', 'second'))).toBe(false)
    } finally {
      release()
      hold = null
    }
  })

  it('refuses a managed job while "Test on my deck" uses the local model (D88)', async () => {
    const small = await startServer(testConfig(), {
      log: recordingLog,
      handleSignals: false,
      generation: {
        managed: async () => ({ baseUrl: 'http://127.0.0.1:9/v1', model: 'm' }),
        managedAvailable: () => true,
        managedTestRunning: () => true,
      },
    })
    try {
      const res = await fetch(`http://127.0.0.1:${small.port}/api/generate/jobs`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ slug: 'bike-gears', provider: { kind: 'managed' } }),
      })
      expect(res.status).toBe(409)
      expect(((await res.json()) as { error: string }).error).toMatch(/Test on my deck/)
      expect(small.generation.queue.list()).toEqual([])
    } finally {
      await small.shutdown()
    }
  })

  it('rate-limits POSTs per client', async () => {
    const small = await startServer(testConfig(), {
      log: recordingLog,
      handleSignals: false,
      generation: { rateLimit: { capacity: 2, perSecond: 0 } },
    })
    try {
      const url = `http://127.0.0.1:${small.port}/api/generate/jobs/AAAAAAAAAAAA/cancel`
      const codes: number[] = []
      for (let i = 0; i < 3; i++) codes.push((await fetch(url, { method: 'POST' })).status)
      expect(codes).toEqual([404, 404, 429])
    } finally {
      await small.shutdown()
    }
  })
})
