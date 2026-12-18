import { isHttpUrl, MODEL_NAME } from './generation.ts'

// ---- API shapes (server `apps/server/src/engines/`, T7.14, D93) ---------------------------------

export const ENGINE_KINDS = ['ollama', 'llamacpp', 'lmstudio', 'other'] as const
export type EngineKind = (typeof ENGINE_KINDS)[number]

/** What the Studio knows of a saved engine: the key is only reported as present. */
export type EngineView = {
  id: string
  name: string
  kind: EngineKind
  baseUrl: string
  model: string
  hasKey: boolean
}

export type ProbeError = {
  code: 'network' | 'timeout' | 'auth' | 'http' | 'bad-response'
  message: string
}

export type ProbeResult = {
  reachable: boolean
  models: string[]
  listError: ProbeError | null
  text: { ok: true; ms: number } | { ok: false; error: ProbeError } | null
  image: { state: 'yes' | 'unsure' | 'no' | 'error'; error: ProbeError | null } | null
}

// ---- The form ------------------------------------------------------------------------------------

/** Typical address of each engine (shown as the placeholder and the starting value). */
export const ENGINE_DEFAULT_URL: Record<EngineKind, string> = {
  ollama: 'http://localhost:11434',
  llamacpp: 'http://localhost:8080',
  lmstudio: 'http://localhost:1234',
  other: 'http://localhost:8000/v1',
}

export type EngineForm = {
  /** Set while an engine is being edited. */
  id: string | null
  name: string
  kind: EngineKind
  baseUrl: string
  model: string
  /** Typed key; empty = keep what is saved (or none). */
  apiKey: string
  /** Remove the saved key on save. */
  clearKey: boolean
}

export function emptyEngineForm(kind: EngineKind = 'ollama'): EngineForm {
  return {
    id: null,
    name: '',
    kind,
    baseUrl: ENGINE_DEFAULT_URL[kind],
    model: '',
    apiKey: '',
    clearKey: false,
  }
}

export const formFromEngine = (e: EngineView): EngineForm => ({
  id: e.id,
  name: e.name,
  kind: e.kind,
  baseUrl: e.baseUrl,
  model: e.model,
  apiKey: '',
  clearKey: false,
})

/**
 * Picking another engine type swaps the address only while it is still the old type's
 * default (or empty), so a typed address is never overwritten.
 */
export function withKind(form: EngineForm, kind: EngineKind): EngineForm {
  const untouched = !form.baseUrl.trim() || form.baseUrl === ENGINE_DEFAULT_URL[form.kind]
  return { ...form, kind, baseUrl: untouched ? ENGINE_DEFAULT_URL[kind] : form.baseUrl }
}

export const MAX_ENGINE_NAME = 40

export type EngineProblem = 'name' | 'url' | 'model' | 'nameTaken'

/** The first thing to fix before an engine can be saved; null when it can. */
export function engineProblem(
  form: EngineForm,
  engines: readonly EngineView[],
): EngineProblem | null {
  const name = form.name.trim()
  if (!name || name.length > MAX_ENGINE_NAME) return 'name'
  if (engines.some((e) => e.id !== form.id && e.name.toLowerCase() === name.toLowerCase())) {
    return 'nameTaken'
  }
  if (!isHttpUrl(form.baseUrl)) return 'url'
  if (!MODEL_NAME.test(form.model.trim())) return 'model'
  return null
}

/** Body of `POST /api/engines`. `apiKey` absent keeps a saved key, "" removes it. */
export function saveBody(form: EngineForm) {
  const key = form.apiKey.trim()
  return {
    ...(form.id ? { id: form.id } : {}),
    name: form.name.trim(),
    kind: form.kind,
    baseUrl: form.baseUrl.trim(),
    model: form.model.trim(),
    ...(key ? { apiKey: key } : form.clearKey ? { apiKey: '' } : {}),
  }
}

/** Body of `POST /api/engines/test`; the model is optional (then only the list is read). */
export function testBody(form: EngineForm) {
  const key = form.apiKey.trim()
  const model = form.model.trim()
  return {
    ...(form.id ? { engineId: form.id } : {}),
    kind: form.kind,
    baseUrl: form.baseUrl.trim(),
    ...(MODEL_NAME.test(model) ? { model } : {}),
    ...(key ? { apiKey: key } : form.clearKey ? { apiKey: '' } : {}),
  }
}

// ---- Test result ---------------------------------------------------------------------------------

export type Verdict =
  | { kind: 'unreachable'; error: ProbeError }
  | { kind: 'listOnly'; models: number }
  | { kind: 'textFailed'; error: ProbeError }
  | { kind: 'ready'; vision: 'yes' | 'unsure' | 'no' | 'error' }

/** One summary line for a probe: the outcome that matters most to the presenter. */
export function verdictOf(r: ProbeResult): Verdict {
  if (!r.reachable) return { kind: 'unreachable', error: r.listError ?? fallbackError }
  if (r.listError?.code === 'auth') return { kind: 'unreachable', error: r.listError }
  if (r.text === null) return { kind: 'listOnly', models: r.models.length }
  if (!r.text.ok) return { kind: 'textFailed', error: r.text.error }
  return { kind: 'ready', vision: r.image?.state ?? 'error' }
}

const fallbackError: ProbeError = { code: 'network', message: 'no answer' }

/** Whether question generation can use this engine (it needs a model that sees slide images). */
export const canGenerate = (v: Verdict) => v.kind === 'ready' && v.vision === 'yes'

const ERROR_CODES = ['network', 'timeout', 'auth', 'http', 'bad-response']

/** i18n key of a probe error title; unknown codes read as "http". */
export function probeErrorKey(code: string): string {
  return `studio.localAi.engines.error.${ERROR_CODES.includes(code) ? code : 'http'}`
}

/** `qwen3-vl:8b · localhost:11434` for lists. */
export function engineSubtitle(e: Pick<EngineView, 'model' | 'baseUrl'>): string {
  try {
    return `${e.model} · ${new URL(e.baseUrl).host}`
  } catch {
    return e.model
  }
}

/** Saved engines as they appear in selectors: stable by name. */
export function sortEngines(list: readonly EngineView[]): EngineView[] {
  return [...list].sort((a, b) => a.name.localeCompare(b.name))
}
