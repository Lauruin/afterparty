import { randomBytes } from 'node:crypto'
import { existsSync } from 'node:fs'
import { rename, rm } from 'node:fs/promises'
import { join } from 'node:path'
import {
  createAnthropicProvider,
  createOpenAiProvider,
  GenerationCancelled,
  type generatePack,
  type ProgressEvent,
  type Provider,
} from '@afterparty/generator'
import { type JobError, JobFailed, toJobError } from './errors.ts'
import type { GenerateProgress, IngestProgress, JobWork } from './jobs.ts'
import { openAiBaseUrl, type ProviderConfig, type StartBody } from './requests.ts'
import type { DeckKind } from './upload.ts'

/** A provider ready to build: the two API shapes of the generator (D77). */
export type ResolvedProvider =
  | { kind: 'anthropic'; apiKey: string; model?: string }
  | { kind: 'openai'; baseUrl: string; model: string; apiKey?: string }

/** Address and model of the built-in llama-server (T7.10 wires it; absent until then). */
export type ManagedModel = () => Promise<{ baseUrl: string; model: string }>

/** A saved engine as a job needs it (T7.14); looked up when the job runs. */
export type EngineLookup = (
  id: string,
) => { baseUrl: string; model: string; apiKey?: string } | undefined

export type IngestFn = (opts: {
  file: string
  kind: DeckKind
  outDir: string
  /** Cancel: stops between slides and while OCR starts (the job is dropped). */
  signal: AbortSignal
  log: (line: string) => void
}) => Promise<{ pageCount: number; sourceFile: string; warnings: string[] }>

export type RunnerDeps = {
  packsDir: string
  ingest: IngestFn
  generate: typeof generatePack
  createProvider: (p: ResolvedProvider) => Provider
  managed: ManagedModel | undefined
  engines?: EngineLookup
}

export function createProvider(p: ResolvedProvider): Provider {
  if (p.kind === 'anthropic') {
    return createAnthropicProvider({ apiKey: p.apiKey, ...(p.model ? { model: p.model } : {}) })
  }
  return createOpenAiProvider({
    baseUrl: p.baseUrl,
    model: p.model,
    ...(p.apiKey ? { apiKey: p.apiKey } : {}),
  })
}

export const ENGINE_MISSING: JobError = {
  code: 'input',
  message: 'this saved engine no longer exists (Studio → Local AI)',
}

export const MANAGED_MISSING: JobError = {
  code: 'input',
  message: 'the built-in local model is not set up yet (Studio → Local AI)',
}

export async function resolveProvider(
  c: ProviderConfig,
  managed: ManagedModel | undefined,
  engines?: EngineLookup,
): Promise<ResolvedProvider> {
  switch (c.kind) {
    case 'anthropic':
      return { kind: 'anthropic', apiKey: c.apiKey, ...(c.model ? { model: c.model } : {}) }
    case 'ollama':
      return { kind: 'openai', baseUrl: openAiBaseUrl(c.baseUrl, 'ollama'), model: c.model }
    case 'openai':
      return {
        kind: 'openai',
        baseUrl: openAiBaseUrl(c.baseUrl, 'openai'),
        model: c.model,
        ...(c.apiKey ? { apiKey: c.apiKey } : {}),
      }
    case 'engine': {
      const e = engines?.(c.engineId)
      if (!e) throw new JobFailed(ENGINE_MISSING)
      return {
        kind: 'openai',
        baseUrl: e.baseUrl,
        model: e.model,
        ...(e.apiKey ? { apiKey: e.apiKey } : {}),
      }
    }
    case 'managed': {
      if (!managed) throw new JobFailed(MANAGED_MISSING)
      const m = await managed()
      return { kind: 'openai', baseUrl: m.baseUrl, model: m.model }
    }
  }
}

/** Keys of a provider config (to scrub from messages). */
export function providerSecrets(c: ProviderConfig): string[] {
  return 'apiKey' in c && c.apiKey ? [c.apiKey] : []
}

/** `page 3/20: …` lines of the ingest log → progress; other lines → null. */
export function parseIngestLine(line: string): IngestProgress | null {
  const m = /^page (\d+)\/(\d+)\b/.exec(line)
  return m ? { phase: 'ingest', page: Number(m[1]), pages: Number(m[2]) } : null
}

export const START_PROGRESS: GenerateProgress = {
  phase: 'generate',
  step: 'plan',
  batch: 0,
  batches: 0,
  batchesDone: 0,
  items: 0,
  inputTokens: 0,
  outputTokens: 0,
}

/** Folds a generator progress event into the job's progress (pure). */
export function applyProgress(p: GenerateProgress, e: ProgressEvent): GenerateProgress {
  const tokens = { inputTokens: e.usage.inputTokens, outputTokens: e.usage.outputTokens }
  switch (e.type) {
    case 'step':
      return { ...p, ...tokens, step: e.step, batch: e.batch, batches: e.batches || p.batches }
    case 'batch':
      return {
        ...p,
        ...tokens,
        batches: e.batches,
        batchesDone: Math.max(p.batchesDone, e.batch),
        items: p.items + e.kept,
      }
    case 'done':
      return { ...p, ...tokens, step: 'write', batchesDone: p.batches, items: e.items }
  }
}

/** Ingest warnings shown in the Studio (e.g. OCR unavailable); the rest are in the server log. */
const MAX_WARNINGS = 5

/**
 * Moves a finished ingest from its staging folder to `outDir`. An older draft of the same slug
 * (no pack.json) is replaced only now; its generator step cache moves along, since its keys
 * carry the deck hash.
 */
async function installDraft(stage: string, outDir: string) {
  const oldCache = join(outDir, '.cache')
  if (existsSync(oldCache) && !existsSync(join(stage, '.cache'))) {
    await rename(oldCache, join(stage, '.cache'))
  }
  await rm(outDir, { recursive: true, force: true })
  await rename(stage, outDir)
}

/**
 * Upload → `content/packs/<slug>/ingest.json` + slides (PDF, or PPTX via LibreOffice; OCR auto).
 * Ingest writes into a hidden staging folder next to the packs, so a failed or cancelled upload
 * never touches an existing draft of the same name.
 */
export function ingestWork(
  deps: Pick<RunnerDeps, 'packsDir' | 'ingest'>,
  job: { file: string; kind: DeckKind; slug: string },
): JobWork {
  return async ({ signal, progress }) => {
    const outDir = join(deps.packsDir, job.slug)
    const exists = () => existsSync(join(outDir, 'pack.json'))
    const packExists = () =>
      new JobFailed({ code: 'input', message: `a pack named "${job.slug}" exists already` })
    if (exists()) throw packExists()
    const stage = join(deps.packsDir, `.upload-${job.slug}-${randomBytes(4).toString('hex')}`)
    try {
      const r = await deps.ingest({
        file: job.file,
        kind: job.kind,
        outDir: stage,
        signal,
        log: (line) => {
          const p = parseIngestLine(line)
          if (p) progress(p)
        },
      })
      if (signal.aborted) throw new GenerationCancelled()
      if (exists()) throw packExists()
      await installDraft(stage, outDir)
      return {
        phase: 'ingest',
        pageCount: r.pageCount,
        sourceFile: r.sourceFile,
        warnings: r.warnings.slice(0, MAX_WARNINGS).map((w) => w.slice(0, 300)),
      }
    } catch (e) {
      await rm(stage, { recursive: true, force: true })
      if (signal.aborted) throw e
      throw e instanceof JobFailed ? e : new JobFailed(toJobError(e, []))
    }
  }
}

/** Generates (or regenerates) `content/packs/<slug>/` from its ingest.json; keeps overrides.json. */
export function generateWork(
  deps: Pick<RunnerDeps, 'packsDir' | 'generate' | 'createProvider' | 'managed' | 'engines'>,
  body: StartBody,
): JobWork {
  const secrets = providerSecrets(body.provider)
  return async ({ signal, progress }) => {
    try {
      const resolved = await resolveProvider(body.provider, deps.managed, deps.engines)
      if (resolved.apiKey) secrets.push(resolved.apiKey)
      let p = START_PROGRESS
      progress(p)
      const result = await deps.generate({
        packDir: join(deps.packsDir, body.slug),
        provider: deps.createProvider(resolved),
        ...(resolved.kind === 'openai' ? { endpoint: resolved.baseUrl } : {}),
        ...(body.instructions?.trim() ? { instructions: body.instructions } : {}),
        ...(body.slides && body.slides.length > 0 ? { slides: body.slides } : {}),
        signal,
        onProgress: (e) => {
          p = applyProgress(p, e)
          progress(p)
        },
      })
      return {
        phase: 'generate',
        items: result.items.length,
        dropped: result.dropped.length,
        errors: result.validation.errors.length,
        warnings: result.validation.warnings.length,
        inputTokens: result.usage.inputTokens,
        outputTokens: result.usage.outputTokens,
      }
    } catch (e) {
      if (signal.aborted) throw e
      throw new JobFailed(toJobError(e, secrets))
    }
  }
}
