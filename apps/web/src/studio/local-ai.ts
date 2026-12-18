// ---- API shapes (server `apps/server/src/local-ai/`, T7.10, D80) --------------------------------

export type PresetRole = 'default' | 'lowRam' | 'compare'
export type GermanRating = 'good' | 'ok' | 'weak' | 'notRated'
export type Variant = 'cpu' | 'vulkan' | 'metal'

export type PresetView = {
  id: string
  name: string
  role: PresetRole
  repo: string
  gguf: string
  mmproj: string
  sizeBytes: number
  exactSize: boolean
  revision: string | null
  ramBytes: number
  german: GermanRating
  license: string
  installed: boolean
  downloadedBytes: number
}

export type TaskView = {
  target: { kind: 'model'; presetId: string } | { kind: 'runtime'; variant: Variant }
  state: 'running' | 'done' | 'failed' | 'cancelled'
  step: 'resolving' | 'downloading' | 'extracting' | null
  file: string | null
  doneBytes: number
  totalBytes: number
  error: { code: string; message: string } | null
}

export type RuntimeView = {
  status: 'stopped' | 'starting' | 'ready' | 'failed'
  presetId: string | null
  port: number | null
  error: string | null
  log: string[]
}

export type SampleItem = {
  id: string
  type: string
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
  presetId: string
  /** Saved engine that ran the test (T7.14); null for the built-in model. */
  engineName: string | null
  slides: number[]
  items: SampleItem[]
  dropped: number
  error: { code: string; message: string } | null
  startedAt: string
  finishedAt: string | null
}

export type Readiness = 'ready' | 'noActive' | 'notInstalled' | 'noBinary'

export type LocalAiStatus = {
  modelsDir: string
  presets: PresetView[]
  activePreset: string | null
  readiness: Readiness
  task: TaskView | null
  binary: { source: 'env' | 'downloaded' | 'path'; path: string } | null
  release: { tag: string; variants: Variant[] }
  installedVariant: Variant | null
  runtime: RuntimeView
  sample: SampleView | null
}

export type Hardware = {
  platform: string
  arch: string
  cpu: { model: string; cores: number }
  ram: { totalBytes: number; freeBytes: number }
  disk: { freeBytes: number | null; totalBytes: number | null }
  gpus: { vendor: 'nvidia' | 'apple' | 'other'; name: string; vramBytes: number | null }[]
  accelerator: Variant
  recommendation: { presetId: string | null; budgetBytes: number }
  recommendedVariant: Variant | null
}

export type OllamaView =
  | { reachable: false; url: string }
  | { reachable: true; url: string; models: { name: string; sizeBytes: number }[] }

// ---- Pure helpers ------------------------------------------------------------------------------

/** `6_200_000_000` → `5.8 GB`, `786_432_000` → `750 MB` (binary units, one decimal for GB). */
export function formatBytes(bytes: number): string {
  const gb = bytes / 1024 ** 3
  if (gb >= 1) return `${gb.toFixed(1)} GB`
  return `${Math.max(0, Math.round(bytes / 1024 ** 2))} MB`
}

export const isTaskFor = (task: TaskView | null, presetId: string) =>
  task?.target.kind === 'model' && task.target.presetId === presetId

/** What a preset card shows. */
export type PresetState = 'installed' | 'downloading' | 'partial' | 'none'

export function presetState(p: PresetView, task: TaskView | null): PresetState {
  if (task?.state === 'running' && isTaskFor(task, p.id)) return 'downloading'
  if (p.installed) return 'installed'
  return p.downloadedBytes > 0 ? 'partial' : 'none'
}

/** 0..1 of a running download (0 while resolving). */
export function taskFraction(task: TaskView): number {
  if (task.state === 'done' || task.step === 'extracting') return 1
  return task.totalBytes > 0 ? Math.min(1, task.doneBytes / task.totalBytes) : 0
}

const TASK_ERRORS = ['http', 'network', 'checksum', 'size', 'resolve', 'disk']

/** i18n key of a download error title; unknown codes read as "internal". */
export function taskErrorKey(code: string): string {
  return `studio.localAi.task.error.${TASK_ERRORS.includes(code) ? code : 'internal'}`
}

/** Codes whose title already says everything: the technical message would repeat it. */
const SELF_EXPLAINING = ['checksum', 'size', 'disk']

/** Whether the raw server message is shown under a download error title. */
export function showTaskDetail(code: string): boolean {
  return !SELF_EXPLAINING.includes(code)
}

/** Whether a preset fits the machine's memory budget (null = not measured yet). */
export function fits(p: PresetView, hw: Hardware | null): boolean | null {
  return hw ? p.ramBytes <= hw.recommendation.budgetBytes : null
}

/** Poll fast while something changes on its own (download, server start, test run). */
export function isBusy(s: LocalAiStatus | null): boolean {
  return (
    s !== null &&
    (s.task?.state === 'running' ||
      s.runtime.status === 'starting' ||
      s.sample?.state === 'running')
  )
}

// ---- API calls ---------------------------------------------------------------------------------

/** A refused request with the server's `{error}` text. */
export class LocalAiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
  }
}

async function call<T>(url: string, body?: unknown): Promise<T> {
  const init: RequestInit =
    body === undefined
      ? {}
      : {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
        }
  const r = await fetch(url, init)
  const json = (await r.json().catch(() => ({}))) as T & { error?: string }
  if (!r.ok) throw new LocalAiError(r.status, json.error ?? `HTTP ${r.status}`)
  return json
}

const API = '/api/local-ai'
const id = (s: string) => encodeURIComponent(s)

export const localAiApi = {
  status: () => call<LocalAiStatus>(API),
  hardware: () => call<Hardware>(`${API}/hardware`),
  ollama: () => call<OllamaView>(`${API}/ollama`),
  download: (presetId: string) => call<LocalAiStatus>(`${API}/models/${id(presetId)}/download`, {}),
  remove: (presetId: string) => call<LocalAiStatus>(`${API}/models/${id(presetId)}/delete`, {}),
  setActive: (presetId: string | null) => call<LocalAiStatus>(`${API}/active`, { presetId }),
  downloadRuntime: (variant: Variant) =>
    call<LocalAiStatus>(`${API}/runtime/download`, { variant }),
  cancelDownload: () => call<LocalAiStatus>(`${API}/download/cancel`, {}),
  start: () => call<LocalAiStatus>(`${API}/runtime/start`, {}),
  stop: () => call<LocalAiStatus>(`${API}/runtime/stop`, {}),
  /** `engineId` = a saved external engine (T7.14); absent = the built-in model. */
  test: (slug: string, engineId?: string) =>
    call<LocalAiStatus>(`${API}/test`, { slug, ...(engineId ? { engineId } : {}) }),
  cancelTest: () => call<LocalAiStatus>(`${API}/test/cancel`, {}),
}
