import { scrubSecrets } from '@afterparty/generator'
import { z } from 'zod'
import { type EngineKind, engineUrls } from './schema.ts'

/**
 * "Test connection" (T7.14, D93): list the engine's models, send one tiny text request and one
 * tiny image request. Question generation needs a vision model, so the image result matters most.
 * Every request goes to the address the Studio user typed (an accepted SSRF surface, D93):
 * redirects are not followed and nothing from a response except short, key-scrubbed text is returned.
 */

/** A 64x64 solid red PNG (178 bytes). */
export const RED_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAAeUlEQVR4nO3PQQkAMAzAwCqpf1ETMxF7HINABFzm7H7dcEEDWtCAFjSgBQ1oQQNa0IAWNKAFDWhBA1rQgBY0oAUNaEEDWtCAFjSgBQ1oQQNa0IAWNKAFDWhBA1rQgBY0oAUNaEEDWtCAFjSgBQ1oQQNa0IAWNKAFj13PLIEAOXyUUwAAAABJRU5ErkJggg=='

export type ProbeErrorCode = 'network' | 'timeout' | 'auth' | 'http' | 'bad-response'
export type ProbeError = { code: ProbeErrorCode; message: string }

export type ImageState = 'yes' | 'unsure' | 'no' | 'error'

export type ProbeResult = {
  /** The engine answered at all (any HTTP answer to the model list or the text request). */
  reachable: boolean
  models: string[]
  /** Why the model list is missing (the engine may still answer chat requests). */
  listError: ProbeError | null
  /** Null when no model was given. */
  text: { ok: true; ms: number } | { ok: false; error: ProbeError } | null
  /** yes = the model named the colour, unsure = answered but not correctly, no = image refused. */
  image: { state: ImageState; error: ProbeError | null } | null
}

export type ProbeInput = {
  kind: EngineKind
  baseUrl: string
  model?: string
  apiKey?: string
}

export type ProbeOptions = {
  fetch?: typeof fetch
  listTimeoutMs?: number
  /** A first request may load the model into memory. */
  chatTimeoutMs?: number
  signal?: AbortSignal
}

const MAX_MODELS = 200
const MAX_NAME = 200
const MODEL_NAME = /^[A-Za-z0-9._:/@+-]{1,200}$/

class ProbeFailure extends Error {
  constructor(readonly error: ProbeError) {
    super(error.message)
  }
}

const openAiList = z.object({
  data: z.array(z.looseObject({ id: z.string() })).optional(),
  models: z
    .array(z.looseObject({ name: z.string().optional(), model: z.string().optional() }))
    .optional(),
})
const ollamaTags = z.object({ models: z.array(z.looseObject({ name: z.string() })) })

/** Model names from `/v1/models` (`data[].id`) or llama-server's older `models[].name`. */
export function parseModelList(json: unknown): string[] | null {
  const r = openAiList.safeParse(json)
  if (!r.success) return null
  const names = r.data.data
    ? r.data.data.map((m) => m.id)
    : (r.data.models ?? []).map((m) => m.name ?? m.model ?? '')
  return tidyNames(names)
}

/** Model names from Ollama's `/api/tags`. */
export function parseOllamaTags(json: unknown): string[] | null {
  const r = ollamaTags.safeParse(json)
  return r.success ? tidyNames(r.data.models.map((m) => m.name)) : null
}

/** Only names the generator accepts as a model, unique, sorted, capped. */
function tidyNames(names: string[]): string[] {
  const ok = names.map((n) => n.trim()).filter((n) => n.length <= MAX_NAME && MODEL_NAME.test(n))
  return [...new Set(ok)].sort((a, b) => a.localeCompare(b)).slice(0, MAX_MODELS)
}

/** Whether a model's answer to the red-picture question names the colour (English or German). */
export function namesRed(answer: string): boolean {
  return /\bred\b|\brot\b|\brote[nrms]?\b/i.test(answer)
}

/** The first answer text of an OpenAI chat response; null when the shape is wrong. */
export function chatAnswer(json: unknown): string | null {
  const r = z
    .object({
      choices: z
        .array(z.looseObject({ message: z.looseObject({ content: z.string().nullish() }) }))
        .min(1),
    })
    .safeParse(json)
  return r.success ? (r.data.choices[0]?.message.content ?? '') : null
}

function chatBody(model: string, content: unknown): string {
  return JSON.stringify({
    model,
    stream: false,
    max_tokens: 128,
    messages: [{ role: 'user', content }],
  })
}

export const TEXT_PROMPT = 'Reply with the single word OK.'
export const IMAGE_PROMPT = 'What colour is this picture? Answer with one word.'

export async function probeEngine(
  input: ProbeInput,
  opts: ProbeOptions = {},
): Promise<ProbeResult> {
  const doFetch = opts.fetch ?? fetch
  const urls = engineUrls(input.kind, input.baseUrl)
  const secrets = [input.apiKey]
  const headers: Record<string, string> = input.apiKey
    ? { authorization: `Bearer ${input.apiKey}` }
    : {}

  async function request(url: string, init: RequestInit, timeoutMs: number): Promise<unknown> {
    const signals = [AbortSignal.timeout(timeoutMs), ...(opts.signal ? [opts.signal] : [])]
    let res: Response
    try {
      res = await doFetch(url, {
        ...init,
        headers: { ...headers, ...(init.body ? { 'content-type': 'application/json' } : {}) },
        redirect: 'error',
        signal: AbortSignal.any(signals),
      })
    } catch (e) {
      const timedOut = e instanceof Error && e.name === 'TimeoutError'
      throw new ProbeFailure({
        code: timedOut ? 'timeout' : 'network',
        message: timedOut
          ? `no answer within ${Math.round(timeoutMs / 1000)} s`
          : scrubSecrets(
              `cannot reach the engine: ${(e as Error).cause ?? (e as Error).message}`,
              secrets,
            ),
      })
    }
    if (!res.ok) {
      const detail = scrubSecrets((await res.text().catch(() => '')).replace(/\s+/g, ' '), secrets)
      throw new ProbeFailure({
        code: res.status === 401 || res.status === 403 ? 'auth' : 'http',
        message: `HTTP ${res.status}${detail ? `: ${detail.slice(0, 200)}` : ''}`,
      })
    }
    try {
      return (await res.json()) as unknown
    } catch {
      throw new ProbeFailure({ code: 'bad-response', message: 'the answer is not JSON' })
    }
  }

  const failure = (e: unknown): ProbeError => {
    if (e instanceof ProbeFailure) return e.error
    throw e
  }

  const result: ProbeResult = {
    reachable: false,
    models: [],
    listError: null,
    text: null,
    image: null,
  }

  // 1. The model list.
  try {
    const listUrl = urls.ollamaRoot ? `${urls.ollamaRoot}/api/tags` : `${urls.chat}/models`
    const json = await request(listUrl, { method: 'GET' }, opts.listTimeoutMs ?? 10_000)
    const names = urls.ollamaRoot ? parseOllamaTags(json) : parseModelList(json)
    if (names) {
      result.models = names
      result.reachable = true
    } else {
      result.listError = { code: 'bad-response', message: 'no model list in the answer' }
      result.reachable = true
    }
  } catch (e) {
    result.listError = failure(e)
    // Any HTTP answer proves the engine is there; some servers have no list endpoint.
    result.reachable = result.listError.code !== 'network' && result.listError.code !== 'timeout'
    if (!result.reachable || result.listError.code === 'auth') {
      return result
    }
  }
  if (!input.model) return result

  // 2. One tiny text request, 3. one tiny image request.
  const chatTimeout = opts.chatTimeoutMs ?? 120_000
  const chat = `${urls.chat}/chat/completions`
  const started = Date.now()
  try {
    const answer = chatAnswer(
      await request(
        chat,
        { method: 'POST', body: chatBody(input.model, TEXT_PROMPT) },
        chatTimeout,
      ),
    )
    if (answer === null) {
      result.text = {
        ok: false,
        error: { code: 'bad-response', message: 'unexpected answer shape' },
      }
      return result
    }
    result.text = { ok: true, ms: Date.now() - started }
    result.reachable = true
  } catch (e) {
    result.text = { ok: false, error: failure(e) }
    return result
  }
  try {
    const content = [
      { type: 'text', text: IMAGE_PROMPT },
      { type: 'image_url', image_url: { url: `data:image/png;base64,${RED_PNG_BASE64}` } },
    ]
    const answer = chatAnswer(
      await request(chat, { method: 'POST', body: chatBody(input.model, content) }, chatTimeout),
    )
    result.image = {
      state: answer !== null && namesRed(answer) ? 'yes' : 'unsure',
      error: null,
    }
  } catch (e) {
    const error = failure(e)
    // A refusal of the picture (HTTP 4xx) means "cannot see images"; other failures stay unknown.
    result.image = { state: error.code === 'http' ? 'no' : 'error', error }
  }
  return result
}
