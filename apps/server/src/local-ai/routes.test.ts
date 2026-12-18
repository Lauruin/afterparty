import { request } from 'node:http'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { type RunningServer, startServer } from '../server.ts'
import { testConfig } from '../test-helpers.ts'
import { createRuntime } from './runtime.ts'

const PASSWORD = 'open sesame'
const proxied = { 'x-forwarded-for': '203.0.113.7' }
const basic = (pw: string) => `Basic ${Buffer.from(`studio:${pw}`).toString('base64')}`

let server: RunningServer
let base: string
beforeAll(async () => {
  server = await startServer(testConfig({ studioPassword: PASSWORD }), {
    handleSignals: false,
    localAi: {
      runtime: createRuntime({ preferredPort: 0 }),
      env: { PATH: '' },
      platform: { platform: 'linux', arch: 'x64' },
      bases: {
        hf: 'http://127.0.0.1:9',
        githubApi: 'http://127.0.0.1:9',
        github: 'http://127.0.0.1:9',
      },
    },
  })
  base = `http://127.0.0.1:${server.port}`
})
afterAll(() => server.shutdown())

const post = (path: string, body?: unknown, headers: Record<string, string> = {}) =>
  fetch(`${base}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  })

describe('/api/local-ai routes', () => {
  it('every route needs the Studio auth', async () => {
    const gets = ['/api/local-ai', '/api/local-ai/hardware', '/api/local-ai/ollama']
    const posts = [
      '/api/local-ai/models/qwen3-vl-8b/download',
      '/api/local-ai/models/qwen3-vl-8b/delete',
      '/api/local-ai/active',
      '/api/local-ai/runtime/download',
      '/api/local-ai/download/cancel',
      '/api/local-ai/runtime/start',
      '/api/local-ai/runtime/stop',
      '/api/local-ai/test',
      '/api/local-ai/test/cancel',
    ]
    for (const p of gets)
      expect((await fetch(`${base}${p}`, { headers: proxied })).status).toBe(401)
    for (const p of posts) expect((await post(p, {}, proxied)).status).toBe(401)
    const ok = await fetch(`${base}/api/local-ai`, {
      headers: { ...proxied, authorization: basic(PASSWORD) },
    })
    expect(ok.status).toBe(200)
  })

  it('refuses cross-site POSTs and DNS-rebinding hosts even from loopback (D87)', async () => {
    const del = '/api/local-ai/models/qwen3-vl-8b/delete'
    // A simple no-cors POST from another page: no body, no content type.
    const csrf = await fetch(`${base}${del}`, {
      method: 'POST',
      headers: { origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' },
    })
    expect(csrf.status).toBe(403)
    expect((await post(del, undefined, { origin: 'http://localhost:1' })).status).toBe(403)
    // fetch cannot set Host; node:http can.
    const rebound = await new Promise<number | undefined>((resolve, reject) => {
      const req = request(`${base}/api/local-ai`, { headers: { host: 'evil.example' } }, (res) => {
        res.resume()
        resolve(res.statusCode)
      })
      req.on('error', reject)
      req.end()
    })
    expect(rebound).toBe(401)
    // The Studio itself (same origin) still works.
    const same = await post('/api/local-ai/runtime/stop', undefined, {
      origin: base,
      'sec-fetch-site': 'same-origin',
    })
    expect(same.status).toBe(200)
  })

  it('GET returns presets, readiness and the release; hardware has a recommendation', async () => {
    const s = (await (await fetch(`${base}/api/local-ai`)).json()) as {
      presets: { id: string; license: string; installed: boolean }[]
      readiness: string
      release: { variants: string[] }
      binary: unknown
    }
    expect(s.presets.map((p) => p.id)).toEqual([
      'qwen3-vl-8b',
      'qwen3-vl-4b',
      'ministral-3-3b',
      'gemma-4-12b',
    ])
    expect(s.presets.every((p) => p.license === 'Apache-2.0' && !p.installed)).toBe(true)
    expect(s.readiness).toBe('noActive')
    expect(s.release.variants).toEqual(['cpu', 'vulkan'])
    expect(s.binary).toBeNull()
    const h = (await (await fetch(`${base}/api/local-ai/hardware`)).json()) as {
      ram: { totalBytes: number }
      recommendation: { presetId: string | null }
    }
    expect(h.ram.totalBytes).toBeGreaterThan(0)
    expect('presetId' in h.recommendation).toBe(true)
  })

  it('validates ids and bodies (no URLs or paths from the client)', async () => {
    expect((await post('/api/local-ai/models/..%2Fetc/download')).status).toBe(404)
    expect((await post('/api/local-ai/models/my-model/delete')).status).toBe(404)
    expect((await post('/api/local-ai/active', { presetId: 'x' })).status).toBe(400)
    expect((await post('/api/local-ai/active', { presetId: null, path: '/x' })).status).toBe(400)
    expect((await post('/api/local-ai/runtime/download', { variant: 'cuda' })).status).toBe(400)
    expect(
      (await post('/api/local-ai/runtime/download', { variant: 'cpu', url: 'http://evil' })).status,
    ).toBe(400)
    expect((await post('/api/local-ai/runtime/download', { variant: 'metal' })).status).toBe(400)
    expect((await post('/api/local-ai/test', { slug: '../x' })).status).toBe(400)
    expect((await post('/api/local-ai/test', { slug: 'nope' })).status).toBe(404)
  })

  it('refuses what is not set up, cancels nothing with 409', async () => {
    const r = await post('/api/local-ai/test', { slug: 'bike-gears' })
    expect(r.status).toBe(400)
    expect(((await r.json()) as { error: string }).error).toMatch(/no local model is selected/)
    expect((await post('/api/local-ai/active', { presetId: 'qwen3-vl-8b' })).status).toBe(400)
    expect((await post('/api/local-ai/runtime/start')).status).toBe(400)
    expect((await post('/api/local-ai/download/cancel')).status).toBe(409)
    expect((await post('/api/local-ai/test/cancel')).status).toBe(409)
    expect((await post('/api/local-ai/runtime/stop')).status).toBe(200)
  })

  it('a failed download shows in the status; the generator lists "managed" as not available', async () => {
    expect((await post('/api/local-ai/models/qwen3-vl-4b/download')).status).toBe(200)
    type Task = { state: string; error: { code: string } | null }
    const read = async () =>
      ((await (await fetch(`${base}/api/local-ai`)).json()) as { task: Task | null }).task
    let task = await read()
    for (let i = 0; i < 100 && task?.state !== 'failed'; i++) {
      await new Promise((r) => setTimeout(r, 20))
      task = await read()
    }
    expect(task?.error?.code).toBe('network')
    const gen = (await (await fetch(`${base}/api/generate`)).json()) as {
      managed: { available: boolean }
    }
    expect(gen.managed.available).toBe(false)
    const start = await post('/api/generate/jobs', {
      slug: 'bike-gears',
      provider: { kind: 'managed' },
    })
    expect(start.status).toBe(400)
    expect(((await start.json()) as { error: string }).error).toMatch(/not set up/)
  })
})
