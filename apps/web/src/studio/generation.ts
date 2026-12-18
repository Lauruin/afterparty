import { parseSlideRange } from './slide-range.ts'

// ---- API shapes (server `apps/server/src/generate/`) -------------------------------------------

/** `engine` = one saved external engine (T7.14); it has one button per engine, see `engineId`. */
export type ProviderChoice = 'anthropic' | 'managed' | 'ollama' | 'openai' | 'engine'
/** The fixed provider buttons; saved engines add their own. */
export const PROVIDER_CHOICES: readonly Exclude<ProviderChoice, 'engine'>[] = [
  'anthropic',
  'managed',
  'ollama',
  'openai',
]

export type JobState = 'queued' | 'running' | 'cancelling' | 'done' | 'failed' | 'cancelled'

export type JobProgress =
  | { phase: 'ingest'; page: number; pages: number }
  | {
      phase: 'generate'
      step: 'plan' | 'draft' | 'repair' | 'review' | 'fix' | 'write'
      batch: number
      batches: number
      batchesDone: number
      items: number
      inputTokens: number
      outputTokens: number
    }

export type JobResult =
  | { phase: 'ingest'; pageCount: number; sourceFile: string; warnings: string[] }
  | {
      phase: 'generate'
      items: number
      dropped: number
      errors: number
      warnings: number
      inputTokens: number
      outputTokens: number
    }

export type JobView = {
  id: string
  kind: 'ingest' | 'generate'
  slug: string
  state: JobState
  provider: { kind: ProviderChoice; model: string | null } | null
  progress: JobProgress | null
  result: JobResult | null
  error: { code: string; message: string } | null
  createdAt: string
  startedAt: string | null
  finishedAt: string | null
}

export type DeckDraft = { slug: string; sourceFile: string; pageCount: number }

/**
 * Whether a finished upload still offers "Set up questions": only while its deck waits as a
 * draft (no pack.json yet) and no job for it is queued or running.
 */
export function canSetUpDeck(
  slug: string,
  decks: readonly DeckDraft[],
  busySlugs: ReadonlySet<string>,
): boolean {
  return !busySlugs.has(slug) && decks.some((d) => d.slug === slug)
}

export type ProviderPayload =
  | { kind: 'anthropic'; apiKey: string; model?: string }
  | { kind: 'ollama'; baseUrl: string; model: string }
  | { kind: 'openai'; baseUrl: string; model: string; apiKey?: string }
  | { kind: 'managed' }
  | { kind: 'engine'; engineId: string }

export type StartBody = {
  slug: string
  instructions?: string
  slides?: number[]
  provider: ProviderPayload
}

export const MAX_INSTRUCTIONS = 4000

// ---- Provider settings (localStorage, keys only when "remember" is ticked) ---------------------

export const GEN_STORAGE_KEY = 'afterparty.generator'

export type GenSettings = {
  choice: ProviderChoice
  /** The saved engine used when `choice` is `engine`. */
  engineId: string
  anthropicModel: string
  ollamaUrl: string
  ollamaModel: string
  customUrl: string
  customModel: string
  /** Keep the keys on this device (localStorage). Off: they live only in this page's memory. */
  remember: boolean
  anthropicKey: string
  customKey: string
}

export const DEFAULT_OLLAMA_URL = 'http://localhost:11434'
export const DEFAULT_CUSTOM_URL = 'http://localhost:8080/v1'

export function defaultGenSettings(): GenSettings {
  return {
    choice: 'anthropic',
    engineId: '',
    anthropicModel: '',
    ollamaUrl: DEFAULT_OLLAMA_URL,
    ollamaModel: '',
    customUrl: DEFAULT_CUSTOM_URL,
    customModel: '',
    remember: false,
    anthropicKey: '',
    customKey: '',
  }
}

const ENGINE_ID = /^[a-f0-9]{12}$/

function str(v: unknown, max: number, fallback = ''): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : fallback
}

/** Never throws: broken or foreign JSON falls back to the defaults field by field. */
export function parseGenSettings(raw: string | null): GenSettings {
  const out = defaultGenSettings()
  if (!raw) return out
  let d: unknown
  try {
    d = JSON.parse(raw)
  } catch {
    return out
  }
  if (typeof d !== 'object' || d === null || Array.isArray(d)) return out
  const o = d as Record<string, unknown>
  if (PROVIDER_CHOICES.includes(o.choice as never) || o.choice === 'engine') {
    out.choice = o.choice as ProviderChoice
  }
  out.engineId = typeof o.engineId === 'string' && ENGINE_ID.test(o.engineId) ? o.engineId : ''
  out.anthropicModel = str(o.anthropicModel, 200)
  out.ollamaUrl = str(o.ollamaUrl, 300, DEFAULT_OLLAMA_URL) || DEFAULT_OLLAMA_URL
  out.ollamaModel = str(o.ollamaModel, 200)
  out.customUrl = str(o.customUrl, 300, DEFAULT_CUSTOM_URL) || DEFAULT_CUSTOM_URL
  out.customModel = str(o.customModel, 200)
  out.remember = o.remember === true
  if (out.remember) {
    out.anthropicKey = str(o.anthropicKey, 400)
    out.customKey = str(o.customKey, 400)
  }
  return out
}

/** What goes to localStorage: the keys only when the presenter ticked "remember". */
export function serializeGenSettings(s: GenSettings): string {
  const { anthropicKey, customKey, ...rest } = s
  return JSON.stringify(s.remember ? { ...rest, anthropicKey, customKey } : rest)
}

// ---- Start request ------------------------------------------------------------------------------

export function isHttpUrl(text: string): boolean {
  try {
    const u = new URL(text.trim())
    return (u.protocol === 'http:' || u.protocol === 'https:') && !u.username && !u.password
  } catch {
    return false
  }
}

/** Model names as servers spell them (the server checks the same pattern). */
export const MODEL_NAME = /^[A-Za-z0-9._:/@+-]{1,200}$/

export type FormProblem = 'slides' | 'key' | 'url' | 'model' | 'managed' | 'engine' | 'instructions'

/** The provider part of the start request, or the first thing to fix in the form. */
export function providerPayload(
  s: GenSettings,
  managedAvailable: boolean,
  engineIds: readonly string[] = [],
): { ok: true; provider: ProviderPayload } | { ok: false; problem: FormProblem } {
  switch (s.choice) {
    case 'anthropic': {
      const apiKey = s.anthropicKey.trim()
      if (apiKey.length < 8) return { ok: false, problem: 'key' }
      const model = s.anthropicModel.trim()
      return { ok: true, provider: { kind: 'anthropic', apiKey, ...(model ? { model } : {}) } }
    }
    case 'managed':
      return managedAvailable
        ? { ok: true, provider: { kind: 'managed' } }
        : { ok: false, problem: 'managed' }
    case 'engine':
      return engineIds.includes(s.engineId)
        ? { ok: true, provider: { kind: 'engine', engineId: s.engineId } }
        : { ok: false, problem: 'engine' }
    case 'ollama':
    case 'openai': {
      const url = (s.choice === 'ollama' ? s.ollamaUrl : s.customUrl).trim()
      const model = (s.choice === 'ollama' ? s.ollamaModel : s.customModel).trim()
      if (!isHttpUrl(url)) return { ok: false, problem: 'url' }
      if (!MODEL_NAME.test(model)) return { ok: false, problem: 'model' }
      if (s.choice === 'ollama')
        return { ok: true, provider: { kind: 'ollama', baseUrl: url, model } }
      const apiKey = s.customKey.trim()
      return {
        ok: true,
        provider: { kind: 'openai', baseUrl: url, model, ...(apiKey ? { apiKey } : {}) },
      }
    }
  }
}

/** The whole `POST /api/generate/jobs` body, or the first problem to show. */
export function buildStartBody(input: {
  slug: string
  pageCount: number
  slideText: string
  instructions: string
  settings: GenSettings
  managedAvailable: boolean
  /** Ids of the saved engines (T7.14). */
  engineIds?: readonly string[]
}): { ok: true; body: StartBody } | { ok: false; problem: FormProblem } {
  const slides = parseSlideRange(input.slideText, input.pageCount)
  if (slides === null) return { ok: false, problem: 'slides' }
  if (input.instructions.length > MAX_INSTRUCTIONS) return { ok: false, problem: 'instructions' }
  const p = providerPayload(input.settings, input.managedAvailable, input.engineIds)
  if (!p.ok) return p
  const instructions = input.instructions.trim()
  return {
    ok: true,
    body: {
      slug: input.slug,
      ...(instructions ? { instructions } : {}),
      ...(slides.length > 0 ? { slides } : {}),
      provider: p.provider,
    },
  }
}

// ---- Job display ---------------------------------------------------------------------------------

export const isActiveJob = (j: JobView) =>
  j.state === 'queued' || j.state === 'running' || j.state === 'cancelling'

/** 0..1 for the progress bar. Generation: the plan counts as the first of `batches + 1` steps. */
export function jobFraction(j: JobView): number {
  if (j.state === 'done') return 1
  const p = j.progress
  if (!p) return 0
  if (p.phase === 'ingest') return p.pages > 0 ? p.page / p.pages : 0
  if (p.step === 'write') return 1
  if (p.batches === 0) return 0.02
  return (p.batchesDone + 1) / (p.batches + 1)
}

export type Phrase = { key: string; values?: Record<string, number> }

/** The line under the bar as i18n phrases (joined with " · "). */
export function jobStatus(j: JobView): Phrase[] {
  if (j.state !== 'running') return [{ key: `studio.gen.state.${j.state}` }]
  const p = j.progress
  if (!p) return [{ key: j.kind === 'ingest' ? 'studio.gen.step.reading' : 'studio.gen.step.plan' }]
  if (p.phase === 'ingest') {
    return [{ key: 'studio.gen.step.page', values: { page: p.page, pages: p.pages } }]
  }
  const step = { key: `studio.gen.step.${p.step}` }
  if (p.batch === 0) return [step]
  return [
    step,
    { key: 'studio.gen.step.batch', values: { batch: p.batch, batches: p.batches } },
    { key: 'studio.gen.step.items', values: { count: p.items } },
  ]
}

/** Changes whenever the job visibly moves on (state or progress). */
export function progressSignature(j: JobView): string {
  return `${j.state}|${JSON.stringify(j.progress)}`
}

/** No visible progress for this long: show that the job is still alive. */
export const STALL_MS = 8000

/** The "still working" hint for a job whose progress has not moved for a while; null if none. */
export function stallHintKey(j: JobView): string | null {
  if (j.state === 'cancelling') return 'studio.gen.slow.cancel'
  if (j.state !== 'running') return null
  return j.kind === 'ingest' ? 'studio.gen.slow.ingest' : 'studio.gen.slow.generate'
}

const ERROR_CODES = [
  'input',
  'auth',
  'http',
  'network',
  'timeout',
  'refused',
  'bad-response',
  'failed',
  'internal',
]

/** i18n key of the error title; unknown codes read as "internal". */
export function errorTitleKey(code: string): string {
  return `studio.gen.error.${ERROR_CODES.includes(code) ? code : 'internal'}`
}

/** `104857600` → `100 MB`. */
export function formatMegabytes(bytes: number): string {
  return `${Math.round(bytes / (1024 * 1024))} MB`
}

/** Jobs to show: active ones first (oldest first, the order they run), then the finished ones. */
export function sortJobs(jobs: readonly JobView[]): JobView[] {
  const active = jobs.filter(isActiveJob).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  const finished = jobs
    .filter((j) => !isActiveJob(j))
    .sort((a, b) => (b.finishedAt ?? '').localeCompare(a.finishedAt ?? ''))
  return [...active, ...finished]
}
