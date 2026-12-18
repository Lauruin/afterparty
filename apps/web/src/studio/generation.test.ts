import { describe, expect, it } from 'vitest'
import {
  buildStartBody,
  canSetUpDeck,
  defaultGenSettings,
  errorTitleKey,
  formatMegabytes,
  type GenSettings,
  isHttpUrl,
  type JobProgress,
  type JobView,
  jobFraction,
  jobStatus,
  parseGenSettings,
  progressSignature,
  serializeGenSettings,
  sortJobs,
  stallHintKey,
} from './generation.ts'

const KEY = 'sk-ant-api03-0123456789'
const settings = (patch: Partial<GenSettings> = {}): GenSettings => ({
  ...defaultGenSettings(),
  ...patch,
})

function job(patch: Partial<JobView> = {}): JobView {
  return {
    id: 'AAAAAAAAAAAA',
    kind: 'generate',
    slug: 'gears',
    state: 'running',
    provider: null,
    progress: null,
    result: null,
    error: null,
    createdAt: '2026-12-17T10:00:00.000Z',
    startedAt: null,
    finishedAt: null,
    ...patch,
  }
}

type Step = Extract<JobProgress, { phase: 'generate' }>['step']
const gen = (batchesDone: number, batches: number, step: Step = 'draft', batch = 1) => ({
  phase: 'generate' as const,
  step,
  batch,
  batches,
  batchesDone,
  items: 4,
  inputTokens: 0,
  outputTokens: 0,
})

describe('saved engines as a provider', () => {
  const ID = 'abcdef012345'
  const ids = [ID]
  const input = {
    slug: 'talk',
    pageCount: 5,
    slideText: '',
    instructions: '',
    managedAvailable: false,
  }

  it('sends only the engine id, never an address or key', () => {
    const r = buildStartBody({
      ...input,
      settings: settings({ choice: 'engine', engineId: ID }),
      engineIds: ids,
    })
    expect(r).toMatchObject({ ok: true, body: { provider: { kind: 'engine', engineId: ID } } })
    expect(JSON.stringify(r)).not.toMatch(/apiKey|baseUrl/)
  })

  it('a missing or deleted engine is a form problem', () => {
    const s = settings({ choice: 'engine', engineId: ID })
    expect(buildStartBody({ ...input, settings: s })).toEqual({ ok: false, problem: 'engine' })
    expect(buildStartBody({ ...input, settings: s, engineIds: ['aaaaaaaaaaaa'] })).toEqual({
      ok: false,
      problem: 'engine',
    })
  })

  it('the choice survives storage; a bad id does not', () => {
    const s = settings({ choice: 'engine', engineId: ID })
    expect(parseGenSettings(serializeGenSettings(s))).toMatchObject({
      choice: 'engine',
      engineId: ID,
    })
    expect(parseGenSettings(JSON.stringify({ choice: 'engine', engineId: '../x' })).engineId).toBe(
      '',
    )
  })

  it('rejects addresses with credentials', () => {
    expect(isHttpUrl('http://user:pw@host')).toBe(false)
    expect(isHttpUrl('http://host:8080/v1')).toBe(true)
  })
})

describe('provider settings storage', () => {
  it('stores keys only when "remember" is ticked', () => {
    const s = settings({ anthropicKey: KEY, customKey: 'local-key-123' })
    expect(serializeGenSettings(s)).not.toContain(KEY)
    expect(parseGenSettings(serializeGenSettings(s)).anthropicKey).toBe('')
    const kept = parseGenSettings(serializeGenSettings({ ...s, remember: true }))
    expect(kept).toMatchObject({ remember: true, anthropicKey: KEY, customKey: 'local-key-123' })
  })

  it('survives broken or foreign data', () => {
    expect(parseGenSettings(null)).toEqual(defaultGenSettings())
    expect(parseGenSettings('{nope')).toEqual(defaultGenSettings())
    expect(parseGenSettings('[1]')).toEqual(defaultGenSettings())
    const odd = parseGenSettings(
      JSON.stringify({ choice: 'evil', ollamaUrl: 5, anthropicKey: KEY, remember: 'yes' }),
    )
    expect(odd).toEqual(defaultGenSettings())
    expect(
      parseGenSettings(JSON.stringify({ choice: 'ollama', ollamaModel: ' qwen3-vl:8b ' })),
    ).toMatchObject({ choice: 'ollama', ollamaModel: 'qwen3-vl:8b' })
  })
})

describe('buildStartBody', () => {
  const base = {
    slug: 'gears',
    pageCount: 10,
    slideText: '',
    instructions: '',
    managedAvailable: false,
  }

  it('builds a cloud request with the selection and instructions', () => {
    expect(
      buildStartBody({
        ...base,
        slideText: '1-3, 8',
        instructions: '  Audience: first-year students ',
        settings: settings({ anthropicKey: ` ${KEY} `, anthropicModel: 'claude-sonnet-5-5' }),
      }),
    ).toEqual({
      ok: true,
      body: {
        slug: 'gears',
        instructions: 'Audience: first-year students',
        slides: [1, 2, 3, 8],
        provider: { kind: 'anthropic', apiKey: KEY, model: 'claude-sonnet-5-5' },
      },
    })
  })

  it('builds local requests', () => {
    const ollama = buildStartBody({
      ...base,
      settings: settings({ choice: 'ollama', ollamaModel: 'qwen3-vl:8b' }),
    })
    expect(ollama).toEqual({
      ok: true,
      body: {
        slug: 'gears',
        provider: { kind: 'ollama', baseUrl: 'http://localhost:11434', model: 'qwen3-vl:8b' },
      },
    })
    const custom = buildStartBody({
      ...base,
      settings: settings({ choice: 'openai', customModel: 'm', customKey: '' }),
    })
    expect(custom.ok && custom.body.provider).toEqual({
      kind: 'openai',
      baseUrl: 'http://localhost:8080/v1',
      model: 'm',
    })
    expect(
      buildStartBody({
        ...base,
        managedAvailable: true,
        settings: settings({ choice: 'managed' }),
      }),
    ).toMatchObject({ ok: true, body: { provider: { kind: 'managed' } } })
  })

  it('names the first problem', () => {
    const problem = (patch: Partial<typeof base> & { settings?: GenSettings }) => {
      const r = buildStartBody({ ...base, settings: settings({ anthropicKey: KEY }), ...patch })
      return r.ok ? null : r.problem
    }
    expect(problem({ slideText: '0-3' })).toBe('slides')
    expect(problem({ slideText: '11' })).toBe('slides')
    expect(problem({ instructions: 'x'.repeat(4001) })).toBe('instructions')
    expect(problem({ settings: settings() })).toBe('key')
    expect(problem({ settings: settings({ choice: 'managed' }) })).toBe('managed')
    expect(
      problem({ settings: settings({ choice: 'ollama', ollamaUrl: 'ftp://x', ollamaModel: 'm' }) }),
    ).toBe('url')
    expect(problem({ settings: settings({ choice: 'openai', customModel: '' }) })).toBe('model')
    expect(problem({ settings: settings({ choice: 'openai', customModel: 'a b' }) })).toBe('model')
  })
})

describe('job display', () => {
  it('computes the bar fraction', () => {
    expect(jobFraction(job({ progress: null }))).toBe(0)
    expect(
      jobFraction(job({ kind: 'ingest', progress: { phase: 'ingest', page: 5, pages: 10 } })),
    ).toBe(0.5)
    expect(jobFraction(job({ progress: gen(0, 0, 'plan', 0) }))).toBe(0.02)
    expect(jobFraction(job({ progress: gen(1, 3) }))).toBe(0.5)
    expect(jobFraction(job({ progress: gen(3, 3, 'write') }))).toBe(1)
    expect(jobFraction(job({ state: 'done' }))).toBe(1)
  })

  it('describes the current step', () => {
    expect(jobStatus(job({ state: 'queued' }))).toEqual([{ key: 'studio.gen.state.queued' }])
    expect(jobStatus(job({ kind: 'ingest' }))).toEqual([{ key: 'studio.gen.step.reading' }])
    expect(jobStatus(job({ progress: { phase: 'ingest', page: 2, pages: 9 } }))).toEqual([
      { key: 'studio.gen.step.page', values: { page: 2, pages: 9 } },
    ])
    expect(jobStatus(job({ progress: gen(1, 3, 'review', 2) }))).toEqual([
      { key: 'studio.gen.step.review' },
      { key: 'studio.gen.step.batch', values: { batch: 2, batches: 3 } },
      { key: 'studio.gen.step.items', values: { count: 4 } },
    ])
  })

  it('orders active jobs first and maps error codes', () => {
    const jobs = [
      job({ id: 'done1', state: 'done', finishedAt: '2026-12-17T10:05:00.000Z' }),
      job({ id: 'q', state: 'queued', createdAt: '2026-12-17T10:02:00.000Z' }),
      job({ id: 'r', state: 'running', createdAt: '2026-12-17T10:01:00.000Z' }),
      job({ id: 'done2', state: 'failed', finishedAt: '2026-12-17T10:06:00.000Z' }),
    ]
    expect(sortJobs(jobs).map((j) => j.id)).toEqual(['r', 'q', 'done2', 'done1'])
    expect(errorTitleKey('auth')).toBe('studio.gen.error.auth')
    expect(errorTitleKey('weird')).toBe('studio.gen.error.internal')
    expect(formatMegabytes(100 * 1024 * 1024)).toBe('100 MB')
  })
})

describe('stall hint', () => {
  it('names a hint per running kind and for cancelling, none for queued or finished jobs', () => {
    expect(stallHintKey(job({ kind: 'ingest' }))).toBe('studio.gen.slow.ingest')
    expect(stallHintKey(job({}))).toBe('studio.gen.slow.generate')
    expect(stallHintKey(job({ state: 'cancelling' }))).toBe('studio.gen.slow.cancel')
    expect(stallHintKey(job({ state: 'queued' }))).toBeNull()
    expect(stallHintKey(job({ state: 'done' }))).toBeNull()
  })

  it('the signature changes with progress and state only', () => {
    const a = job({ kind: 'ingest', progress: { phase: 'ingest', page: 3, pages: 9 } })
    const b = job({ kind: 'ingest', progress: { phase: 'ingest', page: 4, pages: 9 } })
    expect(progressSignature(a)).not.toBe(progressSignature(b))
    expect(progressSignature(a)).toBe(progressSignature({ ...a, createdAt: 'later' }))
    expect(progressSignature(a)).not.toBe(progressSignature({ ...a, state: 'cancelling' }))
  })
})

describe('canSetUpDeck', () => {
  const decks = [{ slug: 'talk', sourceFile: 'talk.pdf', pageCount: 12 }]
  it('offers set up for a waiting draft', () => {
    expect(canSetUpDeck('talk', decks, new Set())).toBe(true)
  })
  it('hides it once the deck has a pack (no longer a draft)', () => {
    expect(canSetUpDeck('done-talk', decks, new Set())).toBe(false)
  })
  it('hides it while a job for the deck is queued or running', () => {
    expect(canSetUpDeck('talk', decks, new Set(['talk']))).toBe(false)
  })
})
