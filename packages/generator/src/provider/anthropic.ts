import { z } from 'zod'
import { DEFAULT_HTTP, type HttpOptions, ProviderError, postJson } from './http.ts'
import type { CompletionRequest, CompletionResult, Provider } from './types.ts'

/** Default cloud model (plan/overview.md §8 v2); configurable per run. */
export const DEFAULT_ANTHROPIC_MODEL = 'claude-sonnet-5-5'
export const ANTHROPIC_BASE_URL = 'https://api.anthropic.com'
export const ANTHROPIC_VERSION = '2026-10-21'
/** Beta that enables server-side refusal fallbacks with `fallbacks: "default"`. */
export const FALLBACK_BETA = 'server-side-fallback-2026-07-01'
/** Models that accept `fallbacks: "default"` (claude-api skill, 2026-11). */
const FALLBACK_MODELS = new Set([
  'claude-fable-5-2',
  'claude-fable-5-1',
  'claude-opus-5-5',
  'claude-opus-5',
  'claude-sonnet-5-5',
])

export type Effort = 'low' | 'medium' | 'high' | 'xhigh' | 'max'

export type AnthropicConfig = {
  /** BYOK: used for the requests of this run only, never stored or logged. */
  apiKey: string
  model?: string
  baseUrl?: string
  /** Omitted = the model's default effort. */
  effort?: Effort
  maxTokens?: number
  http?: Partial<HttpOptions>
}

type Block =
  | { type: 'text'; text: string }
  | { type: 'image'; source: { type: 'base64'; media_type: string; data: string } }

/** The Messages API request body for one completion (pure; exported for contract tests). */
export function buildAnthropicBody(
  model: string,
  req: CompletionRequest,
  opts: { effort?: Effort; maxTokens: number },
): Record<string, unknown> {
  const content: Block[] = req.user.map((p) =>
    p.type === 'text'
      ? { type: 'text', text: p.text }
      : { type: 'image', source: { type: 'base64', media_type: p.mediaType, data: p.base64 } },
  )
  const outputConfig: Record<string, unknown> = {
    format: { type: 'json_schema', schema: req.schema },
  }
  if (opts.effort) outputConfig.effort = opts.effort
  const body: Record<string, unknown> = {
    model,
    max_tokens: req.maxTokens ?? opts.maxTokens,
    // The system prompt (guide + skills) is identical for every call of a run: cache it.
    system: [{ type: 'text', text: req.system, cache_control: { type: 'ephemeral' } }],
    messages: [{ role: 'user', content }],
    output_config: outputConfig,
  }
  if (FALLBACK_MODELS.has(model)) body.fallbacks = 'default'
  return body
}

export function anthropicHeaders(model: string, apiKey: string): Record<string, string> {
  const h: Record<string, string> = {
    'x-api-key': apiKey,
    'anthropic-version': ANTHROPIC_VERSION,
  }
  if (FALLBACK_MODELS.has(model)) h['anthropic-beta'] = FALLBACK_BETA
  return h
}

/** Only the fields we read; unknown fields and block types are allowed (read by field). */
const responseSchema = z.object({
  model: z.string(),
  stop_reason: z.string().nullable(),
  content: z.array(z.looseObject({ type: z.string(), text: z.string().optional() })),
  usage: z.looseObject({
    input_tokens: z.number(),
    output_tokens: z.number(),
    cache_read_input_tokens: z.number().nullish(),
    cache_creation_input_tokens: z.number().nullish(),
  }),
  stop_details: z.looseObject({ category: z.string().nullish() }).nullish(),
})

export function parseAnthropicResponse(json: unknown): CompletionResult {
  const r = responseSchema.safeParse(json)
  if (!r.success) throw new ProviderError('bad-response', 'Unexpected answer from the Claude API')
  const m = r.data
  if (m.stop_reason === 'refusal') {
    const cat = m.stop_details?.category
    throw new ProviderError('refused', `The model declined the request${cat ? ` (${cat})` : ''}`)
  }
  const text = m.content
    .filter((b) => b.type === 'text' && typeof b.text === 'string')
    .map((b) => b.text)
    .join('')
  return {
    text,
    model: m.model,
    truncated: m.stop_reason === 'max_tokens',
    usage: {
      // Cache writes are billed as input as well.
      inputTokens: m.usage.input_tokens + (m.usage.cache_creation_input_tokens ?? 0),
      outputTokens: m.usage.output_tokens,
      cacheReadTokens: m.usage.cache_read_input_tokens ?? 0,
    },
  }
}

/** Claude Messages API over fetch (D77: one small client per API shape, no SDK). */
export function createAnthropicProvider(config: AnthropicConfig): Provider {
  const model = config.model ?? DEFAULT_ANTHROPIC_MODEL
  const baseUrl = (config.baseUrl ?? ANTHROPIC_BASE_URL).replace(/\/+$/, '')
  const http = { ...DEFAULT_HTTP, ...config.http }
  const maxTokens = config.maxTokens ?? 16_000
  return {
    id: 'anthropic',
    model,
    async complete(req) {
      const json = await postJson(
        `${baseUrl}/v1/messages`,
        anthropicHeaders(model, config.apiKey),
        buildAnthropicBody(model, req, { effort: config.effort, maxTokens }),
        { ...http, signal: req.signal, secrets: [config.apiKey] },
      )
      return parseAnthropicResponse(json)
    },
  }
}
