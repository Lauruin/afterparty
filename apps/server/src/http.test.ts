import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { matchMaker } from '@colyseus/core'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { ROOM_CODE_RE } from './game/room-code.ts'
import { type RunningServer, startServer } from './server.ts'
import { silentLog, tempContentDir, testConfig } from './test-helpers.ts'

let server: RunningServer
let base: string
let contentDir: string
const PASSWORD = 'open sesame'

beforeAll(async () => {
  contentDir = tempContentDir()
  const webDistDir = join(contentDir, 'web-dist')
  mkdirSync(join(webDistDir, 'assets'), { recursive: true })
  writeFileSync(join(webDistDir, 'index.html'), '<!doctype html><title>Afterparty</title>')
  writeFileSync(join(webDistDir, 'assets', 'app.js'), 'console.log(1)')
  server = await startServer(testConfig({ contentDir, webDistDir, studioPassword: PASSWORD }), {
    log: silentLog,
    handleSignals: false,
    interfaces: () => ({
      lo: [
        {
          address: '127.0.0.1',
          family: 'IPv4',
          internal: true,
          netmask: '255.0.0.0',
          mac: '',
          cidr: null,
        },
      ],
      eth0: [
        {
          address: '192.168.1.20',
          family: 'IPv4',
          internal: false,
          netmask: '255.255.255.0',
          mac: '',
          cidr: null,
        },
      ],
    }),
  })
  base = `http://127.0.0.1:${server.port}`
})

afterAll(async () => {
  await server.shutdown()
})

type PackSummaryJson = {
  slug: string
  title: string
  language: string
  updatedAt: string
  itemCounts: Record<string, number>
}
type PackJson = { slug: string; items: unknown[]; disabledItems: unknown[] }
type SessionJson = { code: string; hostSecret: string; joinUrl: string; loopbackOnly: boolean }

async function json<T>(res: Response): Promise<T> {
  return (await res.json()) as T
}

const basic = (pw: string) => `Basic ${Buffer.from(`studio:${pw}`).toString('base64')}`

describe('HTTP API', () => {
  it('keeps GET /api/sessions behind the Studio password', async () => {
    const res = await fetch(`${base}/api/sessions`, {
      headers: { 'x-forwarded-for': '203.0.113.7' },
    })
    expect([401, 403]).toContain(res.status)
  })

  it('GET /api/health', async () => {
    const res = await fetch(`${base}/api/health`)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, version: 'test' })
  })

  it('GET /api/packs lists the packs', async () => {
    const res = await fetch(`${base}/api/packs`)
    expect(res.status).toBe(200)
    const body = await json<{ packs: PackSummaryJson[] }>(res)
    expect(body.packs).toHaveLength(1)
    expect(body.packs[0]).toMatchObject({
      slug: 'bike-gears',
      title: 'How bicycle gears work',
      language: 'en',
    })
    expect(body.packs[0]?.itemCounts.mcq).toBeGreaterThan(0)
    expect(Date.parse(body.packs[0]?.updatedAt ?? '')).not.toBeNaN()
  })

  it('GET /api/packs/:slug returns the merged pack; unknown slugs 404', async () => {
    const res = await fetch(`${base}/api/packs/bike-gears`)
    expect(res.status).toBe(200)
    const body = await json<PackJson>(res)
    expect(body.slug).toBe('bike-gears')
    expect(body.items.length).toBeGreaterThan(10)
    expect(Array.isArray(body.disabledItems)).toBe(true)
    expect((await fetch(`${base}/api/packs/nope`)).status).toBe(404)
    expect((await fetch(`${base}/api/packs/..%2F..`)).status).toBe(404)
  })

  it('gates Studio endpoints for non-local (proxied) requests behind the password', async () => {
    const proxied = { 'x-forwarded-for': '203.0.113.7' }
    const denied = await fetch(`${base}/api/packs`, { headers: proxied })
    expect(denied.status).toBe(401)
    expect(denied.headers.get('www-authenticate')).toMatch(/^Basic/)
    const wrong = await fetch(`${base}/api/packs`, {
      headers: { ...proxied, authorization: basic('nope') },
    })
    expect(wrong.status).toBe(401)
    const ok = await fetch(`${base}/api/packs`, {
      headers: { ...proxied, authorization: basic(PASSWORD) },
    })
    expect(ok.status).toBe(200)
    // health and slides stay public
    expect((await fetch(`${base}/api/health`, { headers: proxied })).status).toBe(200)
  })

  it('POST /api/sessions creates a room', async () => {
    const res = await fetch(`${base}/api/sessions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ packSlug: 'bike-gears', setup: { kind: 'auto', durationMin: 12 } }),
    })
    expect(res.status).toBe(201)
    const body = await json<SessionJson>(res)
    expect(body.code).toMatch(ROOM_CODE_RE)
    expect(body.hostSecret).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(body.joinUrl).toBe(`http://192.168.1.20:${server.port}/play/${body.code}`)
    expect(body.loopbackOnly).toBe(false)
  })

  it('POST /api/sessions syncs the theme setting and rejects unknown themes (T7.17)', async () => {
    const create = (settings: Record<string, unknown>) =>
      fetch(`${base}/api/sessions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ packSlug: 'bike-gears', setup: { kind: 'auto', settings } }),
      })
    const themeOf = (code: string) =>
      (matchMaker.getLocalRoomById(code) as unknown as { state: { theme: string } }).state.theme
    const clean = await create({ theme: 'clean' })
    expect(clean.status).toBe(201)
    expect(themeOf((await json<SessionJson>(clean)).code)).toBe('clean')
    const none = await create({})
    expect(themeOf((await json<SessionJson>(none)).code)).toBe('')
    expect((await create({ theme: 'comic-sans' })).status).toBe(400)
    expect((await create({ theme: 7 })).status).toBe(400)
  })

  it('POST /api/sessions validates the body', async () => {
    const post = (body: string, type = 'application/json') =>
      fetch(`${base}/api/sessions`, { method: 'POST', headers: { 'content-type': type }, body })
    expect((await post('{"packSlug":"bike-gears","setup":{"kind":"weird"}}')).status).toBe(400)
    expect((await post('{"packSlug":"bike-gears","extra":1}')).status).toBe(400)
    expect((await post('not json')).status).toBe(400)
    expect((await post('{}', 'text/plain')).status).toBe(415)
    expect((await post(JSON.stringify({ packSlug: 'x'.repeat(70_000) }))).status).toBe(413)
    expect((await post('{"packSlug":"missing-pack"}')).status).toBe(404)
    expect((await fetch(`${base}/api/sessions`, { method: 'PUT' })).status).toBe(405)
  })

  it('lists and opens saved session reports, with Zod-checked ids and no traversal', async () => {
    const dir = join(contentDir, 'sessions')
    mkdirSync(dir, { recursive: true })
    const result = {
      code: 'ABCD',
      packSlug: 'demo',
      players: [{}, {}],
      startedAt: '2026-12-16T10:00:00.000Z',
      endedAt: '2026-12-16T10:30:00.000Z',
      report: { packTitle: 'Demo', plan: [{}, {}, {}] },
    }
    writeFileSync(join(dir, '2026-12-16-ABCD.json'), JSON.stringify(result))
    writeFileSync(join(dir, '2026-12-15-OLD1.json'), JSON.stringify({ code: 'OLD1' }))
    writeFileSync(join(dir, 'notes.json'), '{}')
    const auth = { authorization: basic(PASSWORD) }

    const list = await json<{ sessions: Record<string, unknown>[] }>(
      await fetch(`${base}/api/sessions`, { headers: auth }),
    )
    expect(list.sessions).toEqual([
      {
        id: '2026-12-16-ABCD',
        code: 'ABCD',
        packSlug: 'demo',
        packTitle: 'Demo',
        startedAt: result.startedAt,
        endedAt: result.endedAt,
        players: 2,
        rounds: 3,
      },
    ])
    const one = await fetch(`${base}/api/sessions/2026-12-16-ABCD`, { headers: auth })
    expect(one.status).toBe(200)
    expect((await json<{ report: unknown }>(one)).report).toEqual(result.report)

    expect((await fetch(`${base}/api/sessions/2026-12-15-OLD1`, { headers: auth })).status).toBe(
      404,
    )
    expect((await fetch(`${base}/api/sessions/2026-12-14-ZZZZ`, { headers: auth })).status).toBe(
      404,
    )
    for (const bad of ['..%2Fpacks', '2026-12-16-abcd', 'notes', '2026-12-16-ABCD.json']) {
      const r = await fetch(`${base}/api/sessions/${bad}`, { headers: auth })
      expect(r.status).toBe(400)
    }
  })

  it('serves slide images and refuses path traversal', async () => {
    const res = await fetch(`${base}/packs/bike-gears/slides/001.webp`)
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('image/webp')
    expect((await res.arrayBuffer()).byteLength).toBeGreaterThan(100)
    expect((await fetch(`${base}/packs/bike-gears/slides/999.png`)).status).toBe(404)
    expect((await fetch(`${base}/packs/bike-gears/slides/..%2Fpack.json`)).status).toBe(404)
    expect(
      (await fetch(`${base}/packs/bike-gears/slides/%2E%2E%2F%2E%2E%2Fpack.json`)).status,
    ).toBe(404)
    expect((await fetch(`${base}/packs/..%2F..%2Fetc/slides/passwd`)).status).toBe(404)
  })

  it('serves the web app with SPA fallback', async () => {
    const index = await fetch(`${base}/play/ABCD`)
    expect(index.status).toBe(200)
    expect(index.headers.get('content-type')).toMatch(/text\/html/)
    expect(await index.text()).toContain('Afterparty')
    const asset = await fetch(`${base}/assets/app.js`)
    expect(asset.status).toBe(200)
    expect(asset.headers.get('cache-control')).toMatch(/immutable/)
    expect((await fetch(`${base}/assets/missing.js`)).status).toBe(404)
    expect((await fetch(`${base}/api/unknown`)).status).toBe(404)
  })

  it('passes matchmaking requests to Colyseus', async () => {
    const res = await fetch(`${base}/matchmake/joinById/ZZZZ`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    })
    const body = await json<unknown>(res)
    expect(JSON.stringify(body)).toMatch(/not found/)
    expect(res.status).not.toBe(200)
  })
})
