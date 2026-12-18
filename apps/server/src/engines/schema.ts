import { z } from 'zod'
import { httpUrl, modelName, openAiBaseUrl } from '../generate/requests.ts'

/** Engines a presenter may already run (T7.14, D93). All speak OpenAI chat; Ollama also its own list. */
export const ENGINE_KINDS = ['ollama', 'llamacpp', 'lmstudio', 'other'] as const
export type EngineKind = (typeof ENGINE_KINDS)[number]

export const MAX_ENGINES = 10

export const engineIdSchema = z.string().regex(/^[a-f0-9]{12}$/)
const engineName = z.string().trim().min(1).max(40)
/** Empty string = "no key" (removes a saved one). */
const secretKey = z.string().trim().max(400)

/** `POST /api/engines`: save a new engine, or update the one named by `id`. */
export const saveBodySchema = z.strictObject({
  id: engineIdSchema.optional(),
  name: engineName,
  kind: z.enum(ENGINE_KINDS),
  baseUrl: httpUrl,
  model: modelName,
  /** Absent = keep the saved key (only while the address is unchanged); "" = remove it. */
  apiKey: secretKey.optional(),
})
export type SaveBody = z.infer<typeof saveBodySchema>

/** `POST /api/engines/test`: list models and, with a model, send a text and an image request. */
export const testBodySchema = z.strictObject({
  /** A saved engine whose key is reused (only while kind and address are unchanged). */
  engineId: engineIdSchema.optional(),
  kind: z.enum(ENGINE_KINDS),
  baseUrl: httpUrl,
  model: modelName.optional(),
  apiKey: secretKey.optional(),
})
export type TestBody = z.infer<typeof testBodySchema>

export type StoredEngine = {
  id: string
  name: string
  kind: EngineKind
  baseUrl: string
  model: string
  /** Server-side only: never part of any response. */
  apiKey?: string
}

/** What the Studio sees of an engine: the key is only reported as present. */
export type EngineView = Omit<StoredEngine, 'apiKey'> & { hasKey: boolean }

export function engineView({ apiKey, ...rest }: StoredEngine): EngineView {
  return { ...rest, hasKey: Boolean(apiKey) }
}

export type EngineUrls = {
  /** OpenAI-compatible base (ends in `/v1`), for `/models` and `/chat/completions`. */
  chat: string
  /** Ollama's own root, for `/api/tags`; null for the other kinds. */
  ollamaRoot: string | null
}

/**
 * Where an engine answers. Ollama is typed as its root, llama-server and LM Studio usually as
 * `http://host:port` (`/v1` is added), "other" is taken as typed (a pasted `/chat/completions`
 * is dropped). The path of the typed URL is kept, so a reverse proxy prefix keeps working.
 */
export function engineUrls(kind: EngineKind, baseUrl: string): EngineUrls {
  if (kind === 'ollama') {
    const chat = openAiBaseUrl(baseUrl, 'ollama')
    return { chat, ollamaRoot: chat.replace(/\/v1$/, '') }
  }
  const u = new URL(baseUrl)
  const bare = u.pathname.replace(/\/+$/, '') === ''
  const typed = kind !== 'other' && bare ? `${u.origin}/v1` : baseUrl
  return { chat: openAiBaseUrl(typed, 'openai'), ollamaRoot: null }
}

/** Addresses that differ only in case or a trailing slash count as the same. */
export function sameAddress(a: string, b: string): boolean {
  const norm = (s: string) => s.trim().replace(/\/+$/, '').toLowerCase()
  return norm(a) === norm(b)
}

/** Address, model and key of a saved engine as the generator's OpenAI client takes them. */
export function engineEndpoint(e: StoredEngine): {
  baseUrl: string
  model: string
  apiKey?: string
} {
  return {
    baseUrl: engineUrls(e.kind, e.baseUrl).chat,
    model: e.model,
    ...(e.apiKey ? { apiKey: e.apiKey } : {}),
  }
}
