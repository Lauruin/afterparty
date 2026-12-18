import { readFileSync, statSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import type { GenerateResult, Provider } from '@afterparty/generator'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { ResolvedProvider } from '../generate/runners.ts'
import { type RunningServer, startServer } from '../server.ts'
import { tempContentDir, testConfig, waitFor } from '../test-helpers.ts'

const PASSWORD = 'open sesame'
const KEY = 'sk-engine-key-0123456789'
const proxied = { 'x-forwarded-for': '203.0.113.7' }
const auth = {
  ...proxied,
  authorization: `Basic ${Buffer.from(`s:${PASSWORD}`).toString('base64')}`,
}

/** A tiny OpenAI-compatible engine on a real port: lists one model, "sees" images, needs a key. */
let engine: Server
let engineUrl: string
const engineAuth: (string | undefined)[] = []
beforeAll(async () => {
  engine = createServer((req, res) => {
    engineAuth.push(req.headers.authorization)
    const send = (status: number, body: unknown) => {
      res.writeHead(status, { 'content-type': 'application/json' })
      res.end(JSON.stringify(body))
    }
    if (req.headers.authorization !== `Bearer ${KEY}`) return send(401, { error: 'bad key' })
    if (req.url === '/v1/models') return send(200, { data: [{ id: 'vl-model' }] })
    let body = ''
    req.on('data', (c) => {
      body += c
    })
    req.on('end', () =>
      send(200, { choices: [{ message: { content: body.includes('image_url') ? 'Red' : 'OK' } }] }),
    )
  })
  await new Promise<void>((r) => engine.listen(0, '127.0.0.1', r))
  engineUrl = `http://127.0.0.1:${(engine.address() as AddressInfo).port}`
})
afterAll(() => new Promise<void>((r) => engine.close(() => r())))

const built: ResolvedProvider[] = []
const sampled: { baseUrl: string; model: string; apiKey?: string }[] = []
const fakeProvider = (p: ResolvedProvider): Provider => {
  built.push(p)
  return {
    id: 'openai',
    model: 'model' in p ? (p.model ?? 'm') : 'm',
    complete: async () => ({}) as never,
  }
}

let server: RunningServer
let base: string
let contentDir: string
beforeAll(async () => {
  contentDir = tempContentDir()
  server = await startServer(testConfig({ contentDir, studioPassword: PASSWORD }), {
    handleSignals: false,
    generation: {
      rateLimit: { capacity: 1000, perSecond: 100 },
      createProvider: fakeProvider,
      generate: async (o) => {
        await o.provider.complete({ system: '', user: [], schemaName: 'x', schema: {} })
        return {
          items: [],
          dropped: [],
          usage: { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0 },
          validation: { errors: [], warnings: [] },
        } as unknown as GenerateResult
      },
    },
    localAi: {
      createProvider: (p) => {
        sampled.push(p)
        return fakeProvider({ kind: 'openai', ...p })
      },
      sample: async () => ({
        slides: [1],
        items: [],
        dropped: [],
        usage: { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0 },
        model: 'm',
      }),
    },
  })
  base = `http://127.0.0.1:${server.port}`
})
afterAll(() => server.shutdown())

const get = (path: string, headers: Record<string, string> = {}) =>
  fetch(`${base}${path}`, { headers })
const post = (path: string, body?: unknown, headers: Record<string, string> = {}) =>
  fetch(`${base}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
type View = { id: string; name: string; hasKey: boolean; model: string }
const save = async (body: unknown) => {
  const r = await post('/api/engines', body)
  return {
    status: r.status,
    json: (await r.json()) as { engine?: View; engines?: View[]; error?: string },
  }
}

const janas = () => ({
  name: 'Janas',
  kind: 'other',
  baseUrl: `${engineUrl}/v1`,
  model: 'vl-model',
})

describe('/api/engines', () => {
  it('every route needs the Studio auth', async () => {
    expect((await get('/api/engines', proxied)).status).toBe(401)
    for (const p of ['/api/engines', '/api/engines/test', '/api/engines/aaaaaaaaaaaa/delete']) {
      expect((await post(p, {}, proxied)).status).toBe(401)
    }
    expect((await get('/api/engines', auth)).status).toBe(200)
  })

  it('saves an engine, never echoes the key, stores it in a private file', async () => {
    const r = await save({ ...janas(), apiKey: KEY })
    expect(r.status).toBe(200)
    expect(r.json.engine).toMatchObject({ name: 'Janas', hasKey: true, model: 'vl-model' })
    const listed = await (await get('/api/engines')).text()
    expect(listed).not.toContain(KEY)
    expect(JSON.stringify(r.json)).not.toContain(KEY)
    const file = join(contentDir, 'engines.json')
    expect(readFileSync(file, 'utf8')).toContain(KEY)
    expect(statSync(file).mode & 0o777).toBe(0o600)
  })

  it('refuses bad bodies and a taken name', async () => {
    expect((await save({ name: 'x' })).status).toBe(400)
    expect((await save({ ...janas(), baseUrl: 'http://u:p@h' })).status).toBe(400)
    expect((await save({ ...janas(), extra: true })).status).toBe(400)
    const dup = await save({ ...janas(), name: 'janas', baseUrl: `${engineUrl}/v1` })
    expect(dup.status).toBe(409)
    expect(
      (await save({ ...janas(), id: 'aaaaaaaaaaaa', name: 'Other', baseUrl: `${engineUrl}/v1` }))
        .status,
    ).toBe(404)
  })

  it('tests an engine: lists models, text answer, vision, using a saved key', async () => {
    const id = ((await (await get('/api/engines')).json()) as { engines: View[] }).engines[0]?.id
    const r = await post('/api/engines/test', {
      engineId: id,
      kind: 'other',
      baseUrl: `${engineUrl}/v1`,
      model: 'vl-model',
    })
    expect(r.status).toBe(200)
    expect(await r.json()).toMatchObject({
      reachable: true,
      models: ['vl-model'],
      text: { ok: true },
      image: { state: 'yes' },
    })
  })

  it('does not send a saved key to another address', async () => {
    const id = ((await (await get('/api/engines')).json()) as { engines: View[] }).engines[0]?.id
    engineAuth.length = 0
    const r = await post('/api/engines/test', {
      engineId: id,
      kind: 'other',
      baseUrl: `${engineUrl}/other/v1`,
    })
    expect(await r.json()).toMatchObject({ listError: { code: 'auth' } })
    // path differs, so the key stays home; the engine saw no Authorization header
    expect(engineAuth).toEqual([undefined])
  })

  it('reports a wrong typed key as auth and an unreachable address as network', async () => {
    const wrong = await (
      await post('/api/engines/test', {
        kind: 'other',
        baseUrl: `${engineUrl}/v1`,
        apiKey: 'nope-nope-nope',
      })
    ).json()
    expect(wrong).toMatchObject({ reachable: true, listError: { code: 'auth' } })
    const down = await (
      await post('/api/engines/test', { kind: 'ollama', baseUrl: 'http://127.0.0.1:9' })
    ).json()
    expect(down).toMatchObject({ reachable: false, listError: { code: 'network' } })
    expect((await post('/api/engines/test', { kind: 'other', baseUrl: 'gopher://x' })).status).toBe(
      400,
    )
  })

  it('a saved engine is a generation provider: the job uses its address, model and key', async () => {
    const id = ((await (await get('/api/engines')).json()) as { engines: View[] }).engines[0]?.id
    built.length = 0
    const missing = await post('/api/generate/jobs', {
      slug: 'bike-gears',
      provider: { kind: 'engine', engineId: 'aaaaaaaaaaaa' },
    })
    expect(missing.status).toBe(404)
    const bad = await post('/api/generate/jobs', {
      slug: 'bike-gears',
      provider: { kind: 'engine', engineId: id, apiKey: 'x' },
    })
    expect(bad.status).toBe(400)
    const r = await post('/api/generate/jobs', {
      slug: 'bike-gears',
      provider: { kind: 'engine', engineId: id },
    })
    expect(r.status).toBe(202)
    const { job } = (await r.json()) as { job: { id: string; provider: unknown } }
    expect(job.provider).toEqual({ kind: 'engine', model: 'vl-model' })
    await waitFor(() => built.length > 0, 3000, 'the job to build its provider')
    expect(built[0]).toEqual({
      kind: 'openai',
      baseUrl: `${engineUrl}/v1`,
      model: 'vl-model',
      apiKey: KEY,
    })
    const state = await (await get('/api/generate')).text()
    expect(state).not.toContain(KEY)
    expect(JSON.parse(state).engines).toMatchObject([{ id, name: 'Janas', hasKey: true }])
  })

  it('"Test on my deck" runs with a saved engine, without the built-in model', async () => {
    const id = ((await (await get('/api/engines')).json()) as { engines: View[] }).engines[0]?.id
    sampled.length = 0
    expect(
      (await post('/api/local-ai/test', { slug: 'bike-gears', engineId: 'aaaaaaaaaaaa' })).status,
    ).toBe(404)
    const r = await post('/api/local-ai/test', { slug: 'bike-gears', engineId: id })
    expect(r.status).toBe(200)
    await waitFor(() => sampled.length > 0, 3000, 'the sample to start')
    expect(sampled[0]).toEqual({ baseUrl: `${engineUrl}/v1`, model: 'vl-model', apiKey: KEY })
    const status = (await (await get('/api/local-ai')).json()) as {
      sample: { engineName: string; presetId: string }
    }
    expect(status.sample).toMatchObject({ engineName: 'Janas', presetId: '' })
    expect(JSON.stringify(status)).not.toContain(KEY)
  })

  it('deletes an engine', async () => {
    const id = ((await (await get('/api/engines')).json()) as { engines: View[] }).engines[0]?.id
    expect((await post('/api/engines/not-an-id/delete')).status).toBe(400)
    expect((await post('/api/engines/aaaaaaaaaaaa/delete')).status).toBe(404)
    const r = await post(`/api/engines/${id}/delete`)
    expect(((await r.json()) as { engines: View[] }).engines).toEqual([])
  })
})
