import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { ProgressEvent } from '@afterparty/generator'
import { describe, expect, it } from 'vitest'
import { JobFailed } from './errors.ts'
import type { JobProgress } from './jobs.ts'
import {
  applyProgress,
  ingestWork,
  parseIngestLine,
  providerSecrets,
  resolveProvider,
  START_PROGRESS,
} from './runners.ts'

const usage = (i: number) => ({ inputTokens: i, outputTokens: i / 10, cacheReadTokens: 0 })

describe('applyProgress', () => {
  it('follows plan → batches → done', () => {
    const events: ProgressEvent[] = [
      { type: 'step', step: 'plan', batch: 0, batches: 0, slides: [], usage: usage(0) },
      { type: 'step', step: 'draft', batch: 1, batches: 2, slides: [1, 2], usage: usage(100) },
      {
        type: 'batch',
        batch: 1,
        batches: 2,
        slides: [1, 2],
        kept: 5,
        dropped: 1,
        cached: false,
        usage: usage(200),
      },
      { type: 'step', step: 'review', batch: 2, batches: 2, slides: [3], usage: usage(300) },
      {
        type: 'batch',
        batch: 2,
        batches: 2,
        slides: [3],
        kept: 4,
        dropped: 0,
        cached: true,
        usage: usage(300),
      },
      { type: 'done', items: 8, dropped: 2, usage: usage(400) },
    ]
    const seen: (typeof START_PROGRESS)[] = []
    for (const e of events) seen.push(applyProgress(seen.at(-1) ?? START_PROGRESS, e))
    expect(seen[1]).toMatchObject({ step: 'draft', batch: 1, batches: 2, batchesDone: 0 })
    expect(seen[2]).toMatchObject({ batchesDone: 1, items: 5, inputTokens: 200 })
    expect(seen[4]).toMatchObject({ batchesDone: 2, items: 9 })
    expect(seen[5]).toMatchObject({
      step: 'write',
      batchesDone: 2,
      items: 8,
      inputTokens: 400,
      outputTokens: 40,
    })
  })
})

describe('parseIngestLine', () => {
  it('reads the page lines of the ingest log', () => {
    expect(parseIngestLine('page 3/20: 5 blocks (OCR)')).toEqual({
      phase: 'ingest',
      page: 3,
      pages: 20,
    })
    expect(parseIngestLine('converting with LibreOffice ...')).toBeNull()
  })
})

describe('resolveProvider', () => {
  it('maps the Studio choices to the two API shapes', async () => {
    expect(
      await resolveProvider({ kind: 'anthropic', apiKey: 'sk-ant-xxxxxxxx' }, undefined),
    ).toEqual({
      kind: 'anthropic',
      apiKey: 'sk-ant-xxxxxxxx',
    })
    expect(
      await resolveProvider(
        { kind: 'ollama', baseUrl: 'http://localhost:11434', model: 'qwen3-vl:8b' },
        undefined,
      ),
    ).toEqual({ kind: 'openai', baseUrl: 'http://localhost:11434/v1', model: 'qwen3-vl:8b' })
    const managed = async () => ({ baseUrl: 'http://127.0.0.1:8080/v1', model: 'qwen3-vl-8b' })
    expect(await resolveProvider({ kind: 'managed' }, managed)).toEqual({
      kind: 'openai',
      baseUrl: 'http://127.0.0.1:8080/v1',
      model: 'qwen3-vl-8b',
    })
    await expect(resolveProvider({ kind: 'managed' }, undefined)).rejects.toBeInstanceOf(JobFailed)
  })

  it('a saved engine resolves through the lookup, with its key; a deleted one fails the job', async () => {
    const engines = (id: string) =>
      id === 'aaaaaaaaaaaa'
        ? { baseUrl: 'http://h:1/v1', model: 'm', apiKey: 'key-123456' }
        : undefined
    expect(
      await resolveProvider({ kind: 'engine', engineId: 'aaaaaaaaaaaa' }, undefined, engines),
    ).toEqual({ kind: 'openai', baseUrl: 'http://h:1/v1', model: 'm', apiKey: 'key-123456' })
    await expect(
      resolveProvider({ kind: 'engine', engineId: 'bbbbbbbbbbbb' }, undefined, engines),
    ).rejects.toBeInstanceOf(JobFailed)
    await expect(
      resolveProvider({ kind: 'engine', engineId: 'aaaaaaaaaaaa' }, undefined),
    ).rejects.toBeInstanceOf(JobFailed)
  })

  it('lists the secrets to scrub', () => {
    expect(providerSecrets({ kind: 'anthropic', apiKey: 'sk-ant-xxxxxxxx' })).toEqual([
      'sk-ant-xxxxxxxx',
    ])
    expect(providerSecrets({ kind: 'openai', baseUrl: 'http://h', model: 'm' })).toEqual([])
  })
})

describe('ingestWork', () => {
  const ctx = (progress: JobProgress[] = [], signal = new AbortController().signal) => ({
    signal,
    progress: (p: JobProgress) => void progress.push(p),
  })

  it('reports pages and returns the deck facts', async () => {
    const packsDir = mkdtempSync(join(tmpdir(), 'ap-runner-'))
    const seen: JobProgress[] = []
    const work = ingestWork(
      {
        packsDir,
        ingest: async ({ log, outDir }) => {
          mkdirSync(outDir)
          log('page 1/2: 3 blocks')
          log('page 2/2: 1 blocks')
          return {
            pageCount: 2,
            sourceFile: 'talk.pdf',
            warnings: Array.from({ length: 8 }, (_, i) => `w${i}`),
          }
        },
      },
      { file: '/tmp/x.pdf', kind: 'pdf', slug: 'talk' },
    )
    expect(await work(ctx(seen))).toEqual({
      phase: 'ingest',
      pageCount: 2,
      sourceFile: 'talk.pdf',
      warnings: ['w0', 'w1', 'w2', 'w3', 'w4'],
    })
    expect(seen.at(-1)).toEqual({ phase: 'ingest', page: 2, pages: 2 })
  })

  it('refuses to overwrite a pack and removes a failed draft', async () => {
    const packsDir = mkdtempSync(join(tmpdir(), 'ap-runner-'))
    mkdirSync(join(packsDir, 'done'))
    writeFileSync(join(packsDir, 'done', 'pack.json'), '{}')
    const never = async () => {
      throw new Error('should not run')
    }
    await expect(
      ingestWork({ packsDir, ingest: never }, { file: 'f', kind: 'pdf', slug: 'done' })(ctx()),
    ).rejects.toMatchObject({ error: { code: 'input' } })

    const broken = ingestWork(
      {
        packsDir,
        ingest: async ({ outDir }) => {
          mkdirSync(join(outDir, 'slides'), { recursive: true })
          throw new JobFailed({ code: 'input', message: 'could not read the deck' })
        },
      },
      { file: 'f', kind: 'pdf', slug: 'broken' },
    )
    await expect(broken(ctx())).rejects.toMatchObject({
      error: { message: 'could not read the deck' },
    })
    expect(existsSync(join(packsDir, 'broken'))).toBe(false)
  })

  it('keeps an earlier draft (and its step cache) when a re-upload fails, replaces it on success', async () => {
    const packsDir = mkdtempSync(join(tmpdir(), 'ap-runner-'))
    const draft = join(packsDir, 'talk')
    mkdirSync(join(draft, '.cache', 'generator', 'k1'), { recursive: true })
    writeFileSync(join(draft, 'ingest.json'), '{"old":true}')
    const ingestOk = async ({ outDir }: { outDir: string }) => {
      expect(outDir).not.toBe(draft) // ingest never writes into the live folder
      mkdirSync(outDir, { recursive: true })
      writeFileSync(join(outDir, 'ingest.json'), '{"new":true}')
      return { pageCount: 1, sourceFile: 'talk.pdf', warnings: [] }
    }
    const broken = ingestWork(
      {
        packsDir,
        ingest: async ({ outDir }) => {
          mkdirSync(join(outDir, 'slides'), { recursive: true })
          throw new Error('corrupt PDF')
        },
      },
      { file: 'f', kind: 'pdf', slug: 'talk' },
    )
    await expect(broken(ctx())).rejects.toBeInstanceOf(JobFailed)
    expect(readFileSync(join(draft, 'ingest.json'), 'utf8')).toBe('{"old":true}')
    expect(existsSync(join(draft, '.cache', 'generator', 'k1'))).toBe(true)

    const cancel = new AbortController()
    const cancelled = ingestWork(
      {
        packsDir,
        ingest: async (o) => {
          const r = await ingestOk(o)
          cancel.abort()
          return r
        },
      },
      { file: 'f', kind: 'pdf', slug: 'talk' },
    )
    await expect(cancelled(ctx([], cancel.signal))).rejects.toThrow(/cancel/i)
    expect(readFileSync(join(draft, 'ingest.json'), 'utf8')).toBe('{"old":true}')

    await ingestWork(
      { packsDir, ingest: ingestOk },
      { file: 'f', kind: 'pdf', slug: 'talk' },
    )(ctx())
    expect(readFileSync(join(draft, 'ingest.json'), 'utf8')).toBe('{"new":true}')
    expect(existsSync(join(draft, '.cache', 'generator', 'k1'))).toBe(true)
    expect(readdirSync(packsDir)).toEqual(['talk']) // no staging folder left behind
  })

  it('passes the job signal to ingest', async () => {
    const packsDir = mkdtempSync(join(tmpdir(), 'ap-runner-'))
    const controller = new AbortController()
    let seen: AbortSignal | null = null
    await expect(
      ingestWork(
        {
          packsDir,
          ingest: async ({ signal }) => {
            seen = signal
            controller.abort()
            signal.throwIfAborted()
            return { pageCount: 1, sourceFile: 'a.pdf', warnings: [] }
          },
        },
        { file: 'f', kind: 'pdf', slug: 'sig' },
      )(ctx([], controller.signal)),
    ).rejects.toBeDefined()
    expect(seen).toBe(controller.signal)
    expect(readdirSync(packsDir)).toEqual([])
  })

  it('drops the result of an ingest cancelled while it ran', async () => {
    const packsDir = mkdtempSync(join(tmpdir(), 'ap-runner-'))
    const controller = new AbortController()
    const work = ingestWork(
      {
        packsDir,
        ingest: async ({ outDir }) => {
          mkdirSync(outDir, { recursive: true })
          writeFileSync(join(outDir, 'ingest.json'), '{}')
          controller.abort()
          return { pageCount: 1, sourceFile: 'a.pdf', warnings: [] }
        },
      },
      { file: 'f', kind: 'pdf', slug: 'gone' },
    )
    await expect(work(ctx([], controller.signal))).rejects.toThrow(/cancel/i)
    expect(existsSync(join(packsDir, 'gone'))).toBe(false)
  })
})
