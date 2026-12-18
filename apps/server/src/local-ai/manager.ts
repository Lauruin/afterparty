import { existsSync } from 'node:fs'
import { arch as osArch, platform as osPlatform } from 'node:os'
import { delimiter, join } from 'node:path'
import { GenerationCancelled, type Provider, sampleItems } from '@afterparty/generator'
import { type Item, PackLoadError } from '@afterparty/pack-schema'
import { type JobError, JobFailed, toJobError } from '../generate/errors.ts'
import type { ManagedModel } from '../generate/runners.ts'
import type { Logger } from '../log.ts'
import { DownloadError } from './download.ts'
import { describeHardware, diskSpace, type Hardware, probeHardware } from './hardware.ts'
import { type InstallStep, installModel, installRuntime } from './installs.ts'
import {
  LLAMA_CPP_TAG,
  llamaServerFile,
  recommendedVariant,
  type Variant,
  variantsFor,
} from './llama-release.ts'
import { DEFAULT_OLLAMA_URL, listOllamaVision, type OllamaView } from './ollama.ts'
import { type ModelPreset, PRESETS, presetById } from './presets.ts'
import { DEFAULT_BASES, type RemoteBases } from './remote.ts'
import { createRuntime, type Runtime, type RuntimeView } from './runtime.ts'
import { createModelStore } from './store.ts'

export type LocalAiOptions = {
  modelsDir: string
  packsDir: string
  log: Logger
  /** env LLAMA_SERVER_PATH: a llama-server the user installed; wins over downloads and PATH. */
  llamaServerPath?: string
  ollamaUrl?: string
  /** Injected in tests. */
  bases?: RemoteBases
  fetch?: typeof fetch
  runtime?: Runtime
  platform?: { platform: string; arch: string }
  env?: NodeJS.ProcessEnv
  probe?: typeof probeHardware
  freeBytes?: () => Promise<number | null>
  sample?: typeof sampleItems
  /** Builds the OpenAI-compatible provider for "Test on my deck". */
  createProvider: (p: { baseUrl: string; model: string; apiKey?: string }) => Provider
  /**
   * A generation job with the "Local (managed)" provider is queued or running. While it is,
   * nothing may restart or stop llama-server under it, and "Test on my deck" waits (D88).
   */
  generationUsesModel?: () => boolean
}

/** A saved external engine as "Test on my deck" uses it (T7.14). */
export type SampleEngine = { name: string; baseUrl: string; model: string; apiKey?: string }

export type TaskTarget = { kind: 'model'; presetId: string } | { kind: 'runtime'; variant: Variant }
export type TaskState = 'running' | 'done' | 'failed' | 'cancelled'
export type TaskView = {
  target: TaskTarget
  state: TaskState
  step: InstallStep['step'] | null
  file: string | null
  doneBytes: number
  totalBytes: number
  error: { code: string; message: string } | null
}

export type BinaryInfo = { source: 'env' | 'downloaded' | 'path'; path: string } | null

/** One generated item as the Studio shows it (no evidence, no internals). */
export type SampleItemView = {
  id: string
  type: Item['type']
  text: string
  options: string[] | null
  correctIndex: number | null
  isTrue: boolean | null
  explanation: string
  slideRefs: number[]
}

export type SampleView = {
  state: 'running' | 'done' | 'failed' | 'cancelled'
  slug: string
  /** Empty when an external engine ran the test. */
  presetId: string
  /** Name of the saved engine that ran the test (T7.14); null for the built-in model. */
  engineName: string | null
  slides: number[]
  items: SampleItemView[]
  dropped: number
  error: JobError | null
  startedAt: string
  finishedAt: string | null
}

export function sampleItemView(it: Item): SampleItemView {
  const base = {
    id: it.id,
    type: it.type,
    explanation: it.explanation,
    slideRefs: it.slideRefs,
    options: null,
    correctIndex: null,
    isTrue: null,
  }
  switch (it.type) {
    case 'mcq':
      return { ...base, text: it.prompt, options: it.options, correctIndex: it.correctIndex }
    case 'truefalse':
      return { ...base, text: it.statement, isTrue: it.isTrue }
    case 'term':
      return { ...base, text: it.word }
    default:
      return { ...base, text: 'prompt' in it && typeof it.prompt === 'string' ? it.prompt : it.id }
  }
}

/** A user-facing message for any install or runtime failure (unknown errors stay generic). */
function installError(e: unknown): { code: string; message: string } {
  if (e instanceof DownloadError) return { code: e.code, message: e.message.slice(0, 300) }
  return { code: 'internal', message: 'internal error (see the server log)' }
}

/**
 * Local model manager (T7.10, D80): hardware check, preset downloads, llama-server install and
 * process, the "Local (managed)" provider, Ollama listing and "Test on my deck".
 */
export function createLocalAi(opts: LocalAiOptions) {
  const store = createModelStore(opts.modelsDir)
  const runtime = opts.runtime ?? createRuntime({ fetch: opts.fetch })
  const plat = opts.platform ?? { platform: osPlatform(), arch: osArch() }
  const env = opts.env ?? process.env
  const bases = opts.bases ?? DEFAULT_BASES
  const freeBytes =
    opts.freeBytes ?? (async () => (await diskSpace(opts.modelsDir))?.freeBytes ?? null)
  const probe = opts.probe ?? probeHardware
  const ollamaUrl = opts.ollamaUrl ?? DEFAULT_OLLAMA_URL
  let task: TaskView | null = null
  let taskAbort: AbortController | null = null
  let sample: SampleView | null = null
  let sampleAbort: AbortController | null = null
  let hardwareCache: { at: number; value: Hardware } | null = null

  function binary(): BinaryInfo {
    if (opts.llamaServerPath && existsSync(opts.llamaServerPath)) {
      return { source: 'env', path: opts.llamaServerPath }
    }
    const downloaded = store.downloadedBinary()
    if (downloaded) return { source: 'downloaded', path: downloaded }
    const file = llamaServerFile(plat.platform)
    for (const dir of (env.PATH ?? '').split(delimiter)) {
      if (dir && existsSync(join(dir, file))) return { source: 'path', path: join(dir, file) }
    }
    return null
  }

  const taskRunning = () => task?.state === 'running'
  const sampleRunning = () => sample?.state === 'running'

  /** Refuses an action that would stop or switch llama-server while something uses it (D88). */
  function assertModelIdle() {
    if (opts.generationUsesModel?.()) {
      throw new LocalAiBusy(
        'a pack generation is using the local model: wait for it to finish or cancel it first',
      )
    }
    if (sampleRunning()) {
      throw new LocalAiBusy('"Test on my deck" is running: wait for it or cancel it first')
    }
  }
  const busyPreset = (id: string) =>
    taskRunning() && task?.target.kind === 'model' && task.target.presetId === id

  function startTask(
    target: TaskTarget,
    work: (ctx: { signal: AbortSignal; report: (s: InstallStep) => void }) => Promise<unknown>,
  ) {
    if (taskRunning()) throw new LocalAiBusy('another download is running')
    const ctrl = new AbortController()
    const view: TaskView = {
      target,
      state: 'running',
      step: null,
      file: null,
      doneBytes: 0,
      totalBytes: 0,
      error: null,
    }
    task = view
    taskAbort = ctrl
    const report = (s: InstallStep) => {
      view.step = s.step
      if (s.step === 'downloading') {
        view.file = s.file
        view.doneBytes = s.doneBytes
        view.totalBytes = s.totalBytes
      }
    }
    void work({ signal: ctrl.signal, report })
      .then(() => {
        view.state = 'done'
      })
      .catch((e: unknown) => {
        if (ctrl.signal.aborted) {
          view.state = 'cancelled'
          return
        }
        view.state = 'failed'
        view.error = installError(e)
        opts.log.warn(`local-ai: ${target.kind} download failed: ${view.error.code}`)
        if (!(e instanceof DownloadError)) opts.log.error(String(e))
      })
      .finally(() => {
        if (taskAbort === ctrl) taskAbort = null
      })
    return view
  }

  function presetView(p: ModelPreset) {
    const m = store.manifest(p.id)
    return {
      ...p,
      sizeBytes: m ? m.files.gguf.size + m.files.mmproj.size : p.approxBytes,
      exactSize: m !== null,
      revision: m?.revision ?? p.revision,
      installed: store.installed(p),
      downloadedBytes: store.downloadedBytes(p),
    }
  }

  /** Active preset + binary + files, or the reason why not (for the provider and the UI). */
  function readiness():
    | { ok: true; preset: ModelPreset; binary: string }
    | { ok: false; reason: 'noActive' | 'notInstalled' | 'noBinary' } {
    const id = store.settings().activePreset
    const preset = id ? presetById(id) : undefined
    if (!preset) return { ok: false, reason: 'noActive' }
    if (!store.installed(preset)) return { ok: false, reason: 'notInstalled' }
    const b = binary()
    if (!b) return { ok: false, reason: 'noBinary' }
    return { ok: true, preset, binary: b.path }
  }

  const NOT_READY: Record<'noActive' | 'notInstalled' | 'noBinary', string> = {
    noActive: 'no local model is selected (Studio → Local AI)',
    notInstalled: 'the selected local model is not downloaded yet (Studio → Local AI)',
    noBinary: 'llama-server is not installed (Studio → Local AI)',
  }

  /** The generator's "Local (managed)" provider: starts llama-server on demand. */
  const managed: ManagedModel = async () => {
    const r = readiness()
    if (!r.ok) throw new JobFailed({ code: 'input', message: NOT_READY[r.reason] })
    const paths = store.paths(r.preset)
    try {
      const baseUrl = await runtime.ensure({ binary: r.binary, ...paths, alias: r.preset.id })
      return { baseUrl, model: r.preset.id }
    } catch (e) {
      throw new JobFailed({
        code: 'failed',
        message: `the local model server did not start: ${(e as Error).message}`.slice(0, 300),
      })
    }
  }

  return {
    store,
    runtime,
    managed,
    managedAvailable: () => readiness().ok,
    /** "Test on my deck" is running (a managed generation waits for it, D88). */
    sampleRunning,

    status() {
      const settings = store.settings()
      return {
        modelsDir: opts.modelsDir,
        presets: PRESETS.map(presetView),
        activePreset: settings.activePreset,
        readiness: (() => {
          const r = readiness()
          return r.ok ? 'ready' : r.reason
        })(),
        task,
        binary: binary(),
        release: { tag: LLAMA_CPP_TAG, variants: variantsFor(plat.platform, plat.arch) },
        installedVariant: settings.runtime?.variant ?? null,
        runtime: runtime.view() satisfies RuntimeView,
        sample,
      }
    },

    async hardware(): Promise<Hardware & { recommendedVariant: Variant | null }> {
      if (!hardwareCache || Date.now() - hardwareCache.at > 30_000) {
        hardwareCache = { at: Date.now(), value: describeHardware(await probe(opts.modelsDir)) }
      }
      const h = hardwareCache.value
      return {
        ...h,
        recommendedVariant: recommendedVariant(plat.platform, plat.arch, h.accelerator),
      }
    },

    ollama: (): Promise<OllamaView> => listOllamaVision(ollamaUrl, opts.fetch),

    downloadModel(id: string) {
      const preset = presetById(id)
      if (!preset) throw new Error(`unknown preset ${id}`)
      return startTask({ kind: 'model', presetId: id }, (c) =>
        installModel(preset, { store, bases, fetch: opts.fetch, freeBytes, ...c }),
      )
    },

    downloadRuntime(variant: Variant) {
      if (!variantsFor(plat.platform, plat.arch).includes(variant)) {
        throw new LocalAiBusy(`no ${variant} build for this platform`, 400)
      }
      // The running server may use the files being replaced.
      const replacesRunning = store.settings().runtime?.variant === variant
      if (replacesRunning) assertModelIdle()
      return startTask({ kind: 'runtime', variant }, async (c) => {
        if (replacesRunning) await runtime.stop()
        await installRuntime(variant, plat, { store, bases, fetch: opts.fetch, freeBytes, ...c })
      })
    },

    cancelDownload(): boolean {
      if (!taskRunning() || !taskAbort) return false
      taskAbort.abort()
      return true
    },

    async deleteModel(id: string) {
      const preset = presetById(id)
      if (!preset) throw new Error(`unknown preset ${id}`)
      if (busyPreset(id)) throw new LocalAiBusy('this model is downloading; cancel first')
      const inUse = runtime.view().presetId === id
      if (inUse || store.settings().activePreset === id) assertModelIdle()
      if (inUse) await runtime.stop()
      await store.remove(preset)
    },

    async setActive(id: string | null) {
      if (id !== null) {
        const preset = presetById(id)
        if (!preset || !store.installed(preset)) {
          throw new LocalAiBusy('download the model before selecting it', 400)
        }
      }
      if (id !== store.settings().activePreset) assertModelIdle()
      if (runtime.view().presetId !== id) await runtime.stop()
      await store.updateSettings({ activePreset: id })
    },

    /** Starts llama-server in the background; the status view shows starting/ready/failed. */
    start() {
      const r = readiness()
      if (!r.ok) throw new LocalAiBusy(NOT_READY[r.reason], 400)
      void managed().catch(() => {})
    },
    async stop() {
      assertModelIdle()
      await runtime.stop()
    },

    /** "Test on my deck": 5 items from a few slides of an existing pack with the active model. */
    startSample(slug: string, engine?: SampleEngine) {
      if (sampleRunning()) throw new LocalAiBusy('a test is already running')
      // An external engine needs neither llama-server nor the downloaded model (T7.14).
      if (!engine && opts.generationUsesModel?.()) {
        throw new LocalAiBusy(
          'a pack generation is using the local model: test again when it has finished',
        )
      }
      const r = engine ? null : readiness()
      if (r && !r.ok) throw new LocalAiBusy(NOT_READY[r.reason], 400)
      const ctrl = new AbortController()
      const view: SampleView = {
        state: 'running',
        slug,
        presetId: r?.ok ? r.preset.id : '',
        engineName: engine?.name ?? null,
        slides: [],
        items: [],
        dropped: 0,
        error: null,
        startedAt: new Date().toISOString(),
        finishedAt: null,
      }
      sample = view
      sampleAbort = ctrl
      const run = opts.sample ?? sampleItems
      void (async () => {
        try {
          const m = engine
            ? {
                baseUrl: engine.baseUrl,
                model: engine.model,
                ...(engine.apiKey ? { apiKey: engine.apiKey } : {}),
              }
            : await managed()
          if (ctrl.signal.aborted) throw new GenerationCancelled()
          const out = await run({
            packDir: join(opts.packsDir, slug),
            provider: opts.createProvider(m),
            count: 5,
            signal: ctrl.signal,
          }).catch((e: unknown) => {
            if (e instanceof PackLoadError) {
              throw new JobFailed({ code: 'input', message: `the pack "${slug}" has errors` })
            }
            throw e
          })
          view.slides = out.slides
          view.items = out.items.map(sampleItemView)
          view.dropped = out.dropped.length
          view.state = 'done'
        } catch (e) {
          if (ctrl.signal.aborted) {
            view.state = 'cancelled'
          } else {
            view.state = 'failed'
            view.error = toJobError(e, [])
            opts.log.warn(`local-ai: test on "${slug}" failed: ${view.error.code}`)
          }
        } finally {
          view.finishedAt = new Date().toISOString()
          if (sampleAbort === ctrl) sampleAbort = null
        }
      })()
      return view
    },

    cancelSample(): boolean {
      if (sample?.state !== 'running' || !sampleAbort) return false
      sampleAbort.abort()
      return true
    },

    async close() {
      taskAbort?.abort()
      sampleAbort?.abort()
      await runtime.stop()
    },
  }
}

/** A request the manager refuses (409 busy by default, or 400). */
export class LocalAiBusy extends Error {
  constructor(
    message: string,
    readonly status: 400 | 409 = 409,
  ) {
    super(message)
  }
}

export type LocalAi = ReturnType<typeof createLocalAi>
