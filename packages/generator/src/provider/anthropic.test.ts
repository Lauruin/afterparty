import { describe, expect, it } from 'vitest'
import {
  ANTHROPIC_VERSION,
  anthropicHeaders,
  buildAnthropicBody,
  createAnthropicProvider,
  FALLBACK_BETA,
  parseAnthropicResponse,
} from './anthropic.ts'
import { ProviderError } from './http.ts'
import type { CompletionRequest } from './types.ts'

const KEY = 'sk-ant-api03-SECRETSECRETSECRET'

const REQ: CompletionRequest = {
  system: 'You write quiz items.',
  user: [
    { type: 'image', mediaType: 'image/png', base64: 'AAAA' },
    { type: 'text', text: 'Slide 1 text' },
  ],
  schemaName: 'quiz_items',
  schema: { type: 'object', properties: {}, additionalProperties: false },
}

const OK = {
  id: 'msg_1',
  type: 'message',
  role: 'assistant',
  model: 'claude-sonnet-5-5',
  stop_reason: 'end_turn',
  stop_details: null,
  content: [
    { type: 'thinking', thinking: '' },
    { type: 'text', text: '{"items":' },
    { type: 'text', text: '[]}' },
  ],
  usage: {
    input_tokens: 1000,
    output_tokens: 50,
    cache_read_input_tokens: 4000,
    cache_creation_input_tokens: 200,
  },
}

type Call = { url: string; init: RequestInit }

function fakeFetch(
  responses: Array<{ status: number; body: unknown; headers?: Record<string, string> }>,
) {
  const calls: Call[] = []
  const fn = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} })
    const r = responses.shift()
    if (!r) throw new Error('no more responses')
    return new Response(typeof r.body === 'string' ? r.body : JSON.stringify(r.body), {
      status: r.status,
      headers: r.headers,
    })
  }) as typeof fetch
  return { fn, calls }
}

const noSleep = async () => {}

describe('Anthropic request body (Messages API contract)', () => {
  it('sends the system prompt cached, images as base64 blocks and the schema as output format', () => {
    const body = buildAnthropicBody('claude-sonnet-5-5', REQ, { maxTokens: 16000 })
    expect(body).toEqual({
      model: 'claude-sonnet-5-5',
      max_tokens: 16000,
      system: [
        { type: 'text', text: 'You write quiz items.', cache_control: { type: 'ephemeral' } },
      ],
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'AAAA' } },
            { type: 'text', text: 'Slide 1 text' },
          ],
        },
      ],
      output_config: { format: { type: 'json_schema', schema: REQ.schema } },
      fallbacks: 'default',
    })
    // Removed on API version 2026-10-21 and on current models: never sent.
    expect(body).not.toHaveProperty('temperature')
    expect(body).not.toHaveProperty('thinking')
  })

  it('adds effort only when configured and fallbacks only for models that take them', () => {
    const body = buildAnthropicBody('claude-haiku-5-5', REQ, { maxTokens: 100, effort: 'low' })
    expect(body.output_config).toEqual({
      format: { type: 'json_schema', schema: REQ.schema },
      effort: 'low',
    })
    expect(body).not.toHaveProperty('fallbacks')
    expect(anthropicHeaders('claude-haiku-5-5', KEY)).not.toHaveProperty('anthropic-beta')
    expect(anthropicHeaders('claude-sonnet-5-5', KEY)).toEqual({
      'x-api-key': KEY,
      'anthropic-version': ANTHROPIC_VERSION,
      'anthropic-beta': FALLBACK_BETA,
    })
  })
})

describe('parseAnthropicResponse', () => {
  it('joins text blocks and reports usage including cache writes', () => {
    expect(parseAnthropicResponse(OK)).toEqual({
      text: '{"items":[]}',
      model: 'claude-sonnet-5-5',
      truncated: false,
      usage: { inputTokens: 1200, outputTokens: 50, cacheReadTokens: 4000 },
    })
  })

  it('marks max_tokens answers as truncated', () => {
    expect(parseAnthropicResponse({ ...OK, stop_reason: 'max_tokens' }).truncated).toBe(true)
  })

  it('throws "refused" on a refusal', () => {
    const refusal = { ...OK, stop_reason: 'refusal', stop_details: { category: 'cyber' } }
    expect(() => parseAnthropicResponse(refusal)).toThrow(/declined.*cyber/)
  })

  it('rejects a body of the wrong shape', () => {
    expect(() => parseAnthropicResponse({ hello: 1 })).toThrow(ProviderError)
  })
})

describe('createAnthropicProvider', () => {
  it('posts to /v1/messages with the key header only', async () => {
    const f = fakeFetch([{ status: 200, body: OK }])
    const p = createAnthropicProvider({ apiKey: KEY, http: { fetch: f.fn } })
    const res = await p.complete(REQ)
    expect(res.text).toBe('{"items":[]}')
    expect(f.calls[0]?.url).toBe('https://api.anthropic.com/v1/messages')
    const headers = f.calls[0]?.init.headers as Record<string, string>
    expect(headers['x-api-key']).toBe(KEY)
    expect(headers['anthropic-version']).toBe('2026-10-21')
    expect(JSON.parse(String(f.calls[0]?.init.body)).model).toBe('claude-sonnet-5-5')
  })

  it('retries 429 and 529 with backoff, then succeeds', async () => {
    const f = fakeFetch([
      {
        status: 429,
        body: { type: 'error', error: { type: 'rate_limit_error', message: 'slow down' } },
        headers: { 'retry-after': '2' },
      },
      {
        status: 529,
        body: { type: 'error', error: { type: 'overloaded_error', message: 'busy' } },
      },
      { status: 200, body: OK },
    ])
    const waits: number[] = []
    const p = createAnthropicProvider({
      apiKey: KEY,
      http: { fetch: f.fn, sleep: async (ms) => void waits.push(ms), retryBaseMs: 10 },
    })
    await p.complete(REQ)
    expect(f.calls).toHaveLength(3)
    expect(waits[0]).toBe(2000)
  })

  it('does not retry a 400 and keeps the key out of the error', async () => {
    const f = fakeFetch([
      {
        status: 400,
        body: {
          type: 'error',
          error: { type: 'invalid_request_error', message: `bad key ${KEY}` },
        },
      },
    ])
    const p = createAnthropicProvider({ apiKey: KEY, http: { fetch: f.fn, sleep: noSleep } })
    const err = await p.complete(REQ).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(ProviderError)
    expect((err as ProviderError).status).toBe(400)
    expect((err as Error).message).toContain('bad key')
    expect((err as Error).message).not.toContain('SECRET')
    expect(f.calls).toHaveLength(1)
  })

  it('gives up after maxRetries 5xx answers', async () => {
    const f = fakeFetch(Array.from({ length: 4 }, () => ({ status: 500, body: 'oops' })))
    const p = createAnthropicProvider({
      apiKey: KEY,
      http: { fetch: f.fn, sleep: noSleep, maxRetries: 3 },
    })
    await expect(p.complete(REQ)).rejects.toMatchObject({ code: 'http', status: 500 })
    expect(f.calls).toHaveLength(4)
  })

  it('stops at once when the caller aborts', async () => {
    const controller = new AbortController()
    controller.abort()
    const f = fakeFetch([{ status: 200, body: OK }])
    const p = createAnthropicProvider({ apiKey: KEY, http: { fetch: f.fn } })
    await expect(p.complete({ ...REQ, signal: controller.signal })).rejects.toMatchObject({
      code: 'aborted',
    })
    expect(f.calls).toHaveLength(0)
  })
})
