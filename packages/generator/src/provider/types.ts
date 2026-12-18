/** The two API shapes the generator speaks (D77). */
export const PROVIDER_IDS = ['anthropic', 'openai'] as const
export type ProviderId = (typeof PROVIDER_IDS)[number]

export type TextPart = { type: 'text'; text: string }
export type ImagePart = {
  type: 'image'
  mediaType: 'image/png' | 'image/jpeg' | 'image/webp'
  /** Base64 without a data: prefix and without newlines. */
  base64: string
}
export type ContentPart = TextPart | ImagePart

/** A JSON Schema object as produced by `z.toJSONSchema` (see json-schema.ts). */
export type JsonSchema = Record<string, unknown>

/** One single-turn, schema-constrained request. Repairs are new requests, not chat turns. */
export type CompletionRequest = {
  system: string
  user: ContentPart[]
  /** Name of the output schema (`[a-zA-Z0-9_-]`), used by OpenAI-compatible servers. */
  schemaName: string
  schema: JsonSchema
  maxTokens?: number
  signal?: AbortSignal
}

export type Usage = {
  inputTokens: number
  outputTokens: number
  /** Tokens read from the provider's prompt cache (Anthropic), if reported. */
  cacheReadTokens: number
}

export type CompletionResult = {
  /** The model's raw text answer (expected to be JSON). */
  text: string
  usage: Usage
  /** The model that answered (may differ from the requested one after a fallback). */
  model: string
  /** True when the answer was cut off by the token limit. */
  truncated: boolean
}

export interface Provider {
  readonly id: ProviderId
  readonly model: string
  complete(request: CompletionRequest): Promise<CompletionResult>
}

export const ZERO_USAGE: Usage = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0 }

export function addUsage(a: Usage, b: Usage): Usage {
  return {
    inputTokens: a.inputTokens + b.inputTokens,
    outputTokens: a.outputTokens + b.outputTokens,
    cacheReadTokens: a.cacheReadTokens + b.cacheReadTokens,
  }
}
