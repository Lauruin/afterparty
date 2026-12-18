import { createServer, type IncomingMessage, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, describe, expect, it } from 'vitest'
import { buildOpenAiBody, createOpenAiProvider, parseOpenAiResponse } from './openai.ts'
import type { CompletionRequest } from './types.ts'

const REQ: CompletionRequest = {
  system: 'You write quiz items.',
  user: [
    { type: 'text', text: 'Slide 1' },
    { type: 'image', mediaType: 'image/png', base64: 'AAAA' },
  ],
  schemaName: 'quiz_items',
  schema: { type: 'object', properties: { items: { type: 'array' } }, required: ['items'] },
}

const OK = {
  id: 'chatcmpl-1',
  object: 'chat.completion',
  model: 'qwen3-vl-8b',
  choices: [
    { index: 0, message: { role: 'assistant', content: '{"items":[]}' }, finish_reason: 'stop' },
  ],
  usage: { prompt_tokens: 900, completion_tokens: 40, total_tokens: 940 },
  timings: { predicted_per_second: 20 },
}

describe('OpenAI-compatible request body (chat completions contract)', () => {
  it('sends images as data-URI image_url parts and the schema as json_schema', () => {
    expect(buildOpenAiBody('qwen3-vl-8b', REQ, { mode: 'json_schema', maxTokens: 4096 })).toEqual({
      model: 'qwen3-vl-8b',
      messages: [
        { role: 'system', content: 'You write quiz items.' },
        {
          role: 'user',
          content: [
            { type: 'text', text: 'Slide 1' },
            { type: 'image_url', image_url: { url: 'data:image/png;base64,AAAA' } },
          ],
        },
      ],
      max_tokens: 4096,
      stream: false,
      response_format: {
        type: 'json_schema',
        json_schema: { name: 'quiz_items', schema: REQ.schema },
      },
    })
  })

  it('puts the schema into the system prompt in json_object mode', () => {
    const body = buildOpenAiBody('m', REQ, { mode: 'json_object', maxTokens: 10 })
    expect(body.response_format).toEqual({ type: 'json_object' })
    const system = (body.messages as Array<{ content: string }>)[0]?.content ?? ''
    expect(system).toContain('You write quiz items.')
    expect(system).toContain(JSON.stringify(REQ.schema))
  })
})

describe('parseOpenAiResponse', () => {
  it('reads content, finish reason and usage', () => {
    expect(parseOpenAiResponse(OK, 'x')).toEqual({
      text: '{"items":[]}',
      model: 'qwen3-vl-8b',
      truncated: false,
      usage: { inputTokens: 900, outputTokens: 40, cacheReadTokens: 0 },
    })
  })

  it('handles missing usage and a length cut-off', () => {
    const r = parseOpenAiResponse(
      { choices: [{ message: { content: null }, finish_reason: 'length' }] },
      'fallback-name',
    )
    expect(r).toEqual({
      text: '',
      model: 'fallback-name',
      truncated: true,
      usage: { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0 },
    })
  })

  it('rejects an answer without choices', () => {
    expect(() => parseOpenAiResponse({ choices: [] }, 'x')).toThrow(/Unexpected answer/)
  })
})

/** A local HTTP server standing in for llama-server / Ollama (no real network). */
type Handler = (
  body: Record<string, unknown>,
  req: IncomingMessage,
) => { status: number; body: unknown }
let server: Server | null = null

async function serve(
  handler: Handler,
): Promise<{ url: string; bodies: Record<string, unknown>[]; auth: (string | undefined)[] }> {
  const bodies: Record<string, unknown>[] = []
  const auth: (string | undefined)[] = []
  server = createServer((req, res) => {
    let data = ''
    req.on('data', (c) => {
      data += c
    })
    req.on('end', () => {
      const body = JSON.parse(data) as Record<string, unknown>
      bodies.push(body)
      auth.push(req.headers.authorization)
      const out = handler(body, req)
      res.writeHead(out.status, { 'content-type': 'application/json' })
      res.end(JSON.stringify(out.body))
    })
  })
  await new Promise<void>((r) => server?.listen(0, '127.0.0.1', r))
  const { port } = server.address() as AddressInfo
  return { url: `http://127.0.0.1:${port}/v1`, bodies, auth }
}

afterEach(async () => {
  await new Promise<void>((r) => (server ? server.close(() => r()) : r()))
  server = null
})

describe('createOpenAiProvider against a local server', () => {
  it('posts to <base>/chat/completions without auth when no key is set', async () => {
    const s = await serve(() => ({ status: 200, body: OK }))
    const p = createOpenAiProvider({ baseUrl: `${s.url}/`, model: 'qwen3-vl-8b' })
    const res = await p.complete(REQ)
    expect(res.text).toBe('{"items":[]}')
    expect(s.auth).toEqual([undefined])
    expect(s.bodies[0]?.model).toBe('qwen3-vl-8b')
  })

  it('sends a configured key as a bearer token', async () => {
    const s = await serve(() => ({ status: 200, body: OK }))
    const p = createOpenAiProvider({ baseUrl: s.url, model: 'm', apiKey: 'sk-local-123456789' })
    await p.complete(REQ)
    expect(s.auth).toEqual(['Bearer sk-local-123456789'])
  })

  it('falls back to json_object when the server rejects json_schema, and stays there', async () => {
    const s = await serve((body) => {
      const rf = body.response_format as { type: string }
      return rf.type === 'json_schema'
        ? {
            status: 400,
            body: {
              error: {
                code: 400,
                message: 'json_schema not supported',
                type: 'invalid_request_error',
              },
            },
          }
        : { status: 200, body: OK }
    })
    const p = createOpenAiProvider({ baseUrl: s.url, model: 'm' })
    await p.complete(REQ)
    await p.complete(REQ)
    expect(s.bodies.map((b) => (b.response_format as { type: string }).type)).toEqual([
      'json_schema',
      'json_object',
      'json_object',
    ])
    expect(p.mode()).toBe('json_object')
  })

  it('reports the first error when both response formats are rejected', async () => {
    const s = await serve((body) => ({
      status: 400,
      body: {
        error: {
          message:
            (body.response_format as { type: string }).type === 'json_schema'
              ? 'image input is not supported - hint: you may need to provide the mmproj'
              : 'other',
        },
      },
    }))
    const p = createOpenAiProvider({ baseUrl: s.url, model: 'm' })
    await expect(p.complete(REQ)).rejects.toThrow(/mmproj/)
    expect(p.mode()).toBe('json_schema')
  })

  it('retries a 503 (model still loading) and times out a server that never answers', async () => {
    let n = 0
    const s = await serve(() =>
      n++ === 0
        ? { status: 503, body: { error: { message: 'Loading model' } } }
        : { status: 200, body: OK },
    )
    const p = createOpenAiProvider({ baseUrl: s.url, model: 'm', http: { retryBaseMs: 1 } })
    await p.complete(REQ)
    expect(n).toBe(2)

    await new Promise<void>((r) => server?.close(() => r()))
    server = createServer(() => {
      // never answers
    })
    await new Promise<void>((r) => server?.listen(0, '127.0.0.1', r))
    const { port } = server.address() as AddressInfo
    const slow = createOpenAiProvider({
      baseUrl: `http://127.0.0.1:${port}/v1`,
      model: 'm',
      http: { timeoutMs: 50, maxRetries: 1, retryBaseMs: 1 },
    })
    await expect(slow.complete(REQ)).rejects.toMatchObject({ code: 'timeout' })
    server.closeAllConnections()
  })

  it('reports an unreachable server as a network error', async () => {
    const p = createOpenAiProvider({
      baseUrl: 'http://127.0.0.1:9/v1',
      model: 'm',
      http: { maxRetries: 0 },
    })
    await expect(p.complete(REQ)).rejects.toMatchObject({ code: 'network' })
  })
})
