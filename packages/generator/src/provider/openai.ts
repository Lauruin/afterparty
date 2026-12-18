import { z } from 'zod'
import { DEFAULT_HTTP, type HttpOptions, ProviderError, postJson } from './http.ts'
import type { CompletionRequest, CompletionResult, Provider } from './types.ts'

/** llama-server's default address; Ollama is http://localhost:11434/v1. */
export const DEFAULT_OPENAI_BASE_URL = 'http://localhost:8080/v1'

export type OpenAiConfig = {
  /** e.g. http://localhost:8080/v1 (llama-server), http://localhost:11434/v1 (Ollama), LM Studio. */
  baseUrl?: string
  model: string
  /** Optional: local servers usually need none. Never stored or logged. */
  apiKey?: string
  maxTokens?: number
  http?: Partial<HttpOptions>
}

/**
 * `json_schema`: OpenAI wrapper form, accepted by llama-server and Ollama.
 * `json_object`: plain JSON mode for servers that reject schemas; the schema then goes into the
 * system prompt and our Zod validation does the rest.
 */
export type ResponseMode = 'json_schema' | 'json_object'

type Part = { type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }

/** Chat completions request body for one completion (pure; exported for contract tests). */
export function buildOpenAiBody(
  model: string,
  req: CompletionRequest,
  opts: { mode: ResponseMode; maxTokens: number },
): Record<string, unknown> {
  const content: Part[] = req.user.map((p) =>
    p.type === 'text'
      ? { type: 'text', text: p.text }
      : { type: 'image_url', image_url: { url: `data:${p.mediaType};base64,${p.base64}` } },
  )
  const system =
    opts.mode === 'json_schema'
      ? req.system
      : `${req.system}\n\nAnswer with one JSON object that matches this JSON Schema:\n${JSON.stringify(req.schema)}`
  return {
    model,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content },
    ],
    max_tokens: req.maxTokens ?? opts.maxTokens,
    stream: false,
    response_format:
      opts.mode === 'json_schema'
        ? { type: 'json_schema', json_schema: { name: req.schemaName, schema: req.schema } }
        : { type: 'json_object' },
  }
}

const responseSchema = z.object({
  model: z.string().optional(),
  choices: z
    .array(
      z.looseObject({
        message: z.looseObject({ content: z.string().nullish() }),
        finish_reason: z.string().nullish(),
      }),
    )
    .min(1),
  usage: z
    .looseObject({
      prompt_tokens: z.number().nullish(),
      completion_tokens: z.number().nullish(),
      prompt_tokens_details: z.looseObject({ cached_tokens: z.number().nullish() }).nullish(),
    })
    .nullish(),
})

export function parseOpenAiResponse(json: unknown, requestedModel: string): CompletionResult {
  const r = responseSchema.safeParse(json)
  if (!r.success) throw new ProviderError('bad-response', 'Unexpected answer from the model server')
  const choice = r.data.choices[0] as z.infer<typeof responseSchema>['choices'][number]
  const u = r.data.usage
  return {
    text: choice.message.content ?? '',
    model: r.data.model ?? requestedModel,
    truncated: choice.finish_reason === 'length',
    usage: {
      inputTokens: u?.prompt_tokens ?? 0,
      outputTokens: u?.completion_tokens ?? 0,
      cacheReadTokens: u?.prompt_tokens_details?.cached_tokens ?? 0,
    },
  }
}

/** A 4xx that means "this server does not support json_schema" rather than a bad request. */
function rejectsSchema(e: unknown): boolean {
  return (
    e instanceof ProviderError &&
    e.code === 'http' &&
    (e.status === 400 || e.status === 422 || e.status === 501)
  )
}

/** OpenAI-compatible chat completions over fetch (llama-server, Ollama, LM Studio, Janas…). */
export function createOpenAiProvider(config: OpenAiConfig): Provider & { mode(): ResponseMode } {
  const baseUrl = (config.baseUrl ?? DEFAULT_OPENAI_BASE_URL).replace(/\/+$/, '')
  const http = { ...DEFAULT_HTTP, timeoutMs: 600_000, ...config.http }
  const maxTokens = config.maxTokens ?? 8192
  const headers: Record<string, string> = config.apiKey
    ? { authorization: `Bearer ${config.apiKey}` }
    : {}
  // Sticky per provider: once json_object worked after a rejection, later calls use it directly.
  let mode: ResponseMode = 'json_schema'

  async function send(req: CompletionRequest, m: ResponseMode): Promise<CompletionResult> {
    const json = await postJson(
      `${baseUrl}/chat/completions`,
      headers,
      buildOpenAiBody(config.model, req, { mode: m, maxTokens }),
      { ...http, signal: req.signal, secrets: [config.apiKey] },
    )
    return parseOpenAiResponse(json, config.model)
  }

  return {
    id: 'openai',
    model: config.model,
    mode: () => mode,
    async complete(req) {
      if (mode === 'json_object') return send(req, mode)
      try {
        return await send(req, 'json_schema')
      } catch (e) {
        if (!rejectsSchema(e)) throw e
        try {
          const result = await send(req, 'json_object')
          mode = 'json_object'
          return result
        } catch (second) {
          // Both shapes rejected: the first error names the real problem (e.g. no vision).
          throw rejectsSchema(second) ? e : second
        }
      }
    },
  }
}
