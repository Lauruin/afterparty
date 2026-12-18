import { describe, expect, it } from 'vitest'
import {
  chatAnswer,
  namesRed,
  parseModelList,
  parseOllamaTags,
  probeEngine,
  RED_PNG_BASE64,
} from './probe.ts'

describe('RED_PNG_BASE64', () => {
  it('is a 64x64 PNG', () => {
    const png = Buffer.from(RED_PNG_BASE64, 'base64')
    expect(png.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    expect(png.readUInt32BE(16)).toBe(64)
    expect(png.readUInt32BE(20)).toBe(64)
    expect(png.subarray(-8, -4).toString('latin1')).toBe('IEND')
  })
})

describe('model lists', () => {
  it('reads OpenAI data[].id and llama-server models[].name, sorted and unique', () => {
    expect(parseModelList({ data: [{ id: 'b' }, { id: 'a' }, { id: 'a' }] })).toEqual(['a', 'b'])
    expect(parseModelList({ models: [{ name: 'x.gguf' }, { model: 'y' }, {}] })).toEqual([
      'x.gguf',
      'y',
    ])
  })
  it('drops names the generator cannot use and rejects other shapes', () => {
    expect(parseModelList({ data: [{ id: 'has space' }, { id: 'ok/Model-1:q4' }] })).toEqual([
      'ok/Model-1:q4',
    ])
    expect(parseModelList({ data: 'x' })).toBeNull()
    expect(parseModelList(null)).toBeNull()
  })
  it('Ollama tags', () => {
    expect(parseOllamaTags({ models: [{ name: 'qwen3-vl:8b', size: 1 }] })).toEqual(['qwen3-vl:8b'])
    expect(parseOllamaTags({ data: [] })).toBeNull()
  })
  it('caps the list at 200 names', () => {
    const data = Array.from({ length: 500 }, (_, i) => ({ id: `m${i}` }))
    expect(parseModelList({ data })).toHaveLength(200)
  })
})

describe('answers', () => {
  it('namesRed matches the colour in English and German, not substrings', () => {
    for (const a of ['Red', 'The picture is red.', 'Rot', 'Rote Fläche'])
      expect(namesRed(a)).toBe(true)
    for (const a of ['', 'Bored', 'Blue', 'Rotation', 'reduced']) expect(namesRed(a)).toBe(false)
  })
  it('chatAnswer reads the first choice or null', () => {
    expect(chatAnswer({ choices: [{ message: { content: 'OK' } }] })).toBe('OK')
    expect(chatAnswer({ choices: [{ message: { content: null } }] })).toBe('')
    expect(chatAnswer({ choices: [] })).toBeNull()
    expect(chatAnswer('x')).toBeNull()
  })
})

type Handler = (url: URL, init: RequestInit) => Response | Promise<Response>
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
const chat = (content: string) => json({ choices: [{ message: { content } }] })
/** Fake fetch with a request log. */
function fake(handler: Handler) {
  const calls: { url: string; method: string; body: string; auth: string | null }[] = []
  const f = (async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = new URL(String(input))
    const headers = new Headers(init.headers)
    calls.push({
      url: url.pathname,
      method: init.method ?? 'GET',
      body: String(init.body ?? ''),
      auth: headers.get('authorization'),
    })
    return handler(url, init)
  }) as typeof fetch
  return { f, calls }
}

describe('probeEngine', () => {
  const input = {
    kind: 'llamacpp',
    baseUrl: 'http://h:8080',
    model: 'vl',
    apiKey: 'sk-secret-12345',
  } as const

  it('a model that sees: lists, answers text, names the colour', async () => {
    const { f, calls } = fake((url, init) =>
      url.pathname === '/v1/models'
        ? json({ data: [{ id: 'vl' }] })
        : String(init.body).includes('image_url')
          ? chat('Red')
          : chat('OK'),
    )
    const r = await probeEngine(input, { fetch: f })
    expect(r).toMatchObject({
      reachable: true,
      models: ['vl'],
      listError: null,
      text: { ok: true },
      image: { state: 'yes' },
    })
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual([
      'GET /v1/models',
      'POST /v1/chat/completions',
      'POST /v1/chat/completions',
    ])
    expect(calls.every((c) => c.auth === 'Bearer sk-secret-12345')).toBe(true)
    expect(calls[2]?.body).toContain('data:image/png;base64,')
  })

  it('Ollama lists /api/tags and chats under /v1', async () => {
    const { f, calls } = fake((url) =>
      url.pathname === '/api/tags' ? json({ models: [{ name: 'q:8b' }] }) : chat('red'),
    )
    const r = await probeEngine(
      { kind: 'ollama', baseUrl: 'http://h:11434', model: 'q:8b' },
      { fetch: f },
    )
    expect(r.models).toEqual(['q:8b'])
    expect(calls.map((c) => c.url)).toEqual([
      '/api/tags',
      '/v1/chat/completions',
      '/v1/chat/completions',
    ])
    expect(calls[0]?.auth).toBeNull()
  })

  it('without a model only the list is requested', async () => {
    const { f, calls } = fake(() => json({ data: [{ id: 'a' }] }))
    const r = await probeEngine({ kind: 'other', baseUrl: 'http://h/v1' }, { fetch: f })
    expect(r).toMatchObject({ reachable: true, models: ['a'], text: null, image: null })
    expect(calls).toHaveLength(1)
  })

  it('an image the model refuses (HTTP 400) is "no"; text still counts', async () => {
    const { f } = fake((_u, init) =>
      String(init.body).includes('image_url')
        ? json({ error: 'image input is not supported' }, 400)
        : chat('OK'),
    )
    const r = await probeEngine({ ...input, baseUrl: 'http://h/v1', kind: 'other' }, { fetch: f })
    expect(r.text).toMatchObject({ ok: true })
    expect(r.image?.state).toBe('no')
    expect(r.image?.error?.message).toContain('HTTP 400')
  })

  it('an answer that is not the colour is "unsure"', async () => {
    const { f } = fake((_u, init) =>
      String(init.body).includes('image_url') ? chat('I cannot tell') : chat('OK'),
    )
    expect((await probeEngine(input, { fetch: f })).image?.state).toBe('unsure')
  })

  it('an engine that is not running is unreachable and nothing else is tried', async () => {
    const { f, calls } = fake(() => {
      throw Object.assign(new TypeError('fetch failed'), {
        cause: new Error('connect ECONNREFUSED'),
      })
    })
    const r = await probeEngine(input, { fetch: f })
    expect(r).toMatchObject({ reachable: false, listError: { code: 'network' }, text: null })
    expect(r.listError?.message).toContain('ECONNREFUSED')
    expect(calls).toHaveLength(1)
  })

  it('a wrong key stops after the list (auth), without leaking the key', async () => {
    const { f, calls } = fake(() => json({ error: 'bad key sk-secret-12345' }, 401))
    const r = await probeEngine(input, { fetch: f })
    expect(r.listError?.code).toBe('auth')
    expect(JSON.stringify(r)).not.toContain('sk-secret-12345')
    expect(r.text).toBeNull()
    expect(calls).toHaveLength(1)
  })

  it('an engine without a model list can still be tested with a typed model', async () => {
    const { f } = fake((url) => (url.pathname.endsWith('/models') ? json({}, 404) : chat('OK')))
    const r = await probeEngine(input, { fetch: f })
    expect(r).toMatchObject({
      reachable: true,
      models: [],
      listError: { code: 'http' },
      text: { ok: true },
    })
  })

  it('a failing text request ends the test; odd shapes are bad-response', async () => {
    const a = await probeEngine(input, {
      fetch: fake((u) =>
        u.pathname.endsWith('/models') ? json({ data: [] }) : json({ error: 'no such model' }, 404),
      ).f,
    })
    expect(a.text).toMatchObject({ ok: false, error: { code: 'http' } })
    expect(a.image).toBeNull()
    const b = await probeEngine(input, {
      fetch: fake((u) =>
        u.pathname.endsWith('/models') ? json({ data: [] }) : json({ nothing: 1 }),
      ).f,
    })
    expect(b.text).toMatchObject({ ok: false, error: { code: 'bad-response' } })
  })

  it('a slow engine times out', async () => {
    const { f } = fake(
      (_u, init) =>
        new Promise<Response>((_ok, fail) =>
          init.signal?.addEventListener('abort', () => fail(init.signal?.reason)),
        ),
    )
    const r = await probeEngine(input, { fetch: f, listTimeoutMs: 20 })
    expect(r.listError?.code).toBe('timeout')
    expect(r.reachable).toBe(false)
  })
})
