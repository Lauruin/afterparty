import { cpSync, existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { matchMaker } from '@colyseus/core'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { applyOverrideChange, overrideBodySchema } from './pack-items.ts'
import { type RunningServer, startServer } from './server.ts'
import { EXAMPLE_PACK_DIR, silentLog, tempContentDir, testConfig } from './test-helpers.ts'

let server: RunningServer
let base: string
let packDir: string
const PASSWORD = 'open sesame'
const JSON_HEADERS = { 'content-type': 'application/json' }

beforeAll(async () => {
  const contentDir = tempContentDir()
  // A real copy: the tests write overrides.json and must not touch the committed example.
  packDir = join(contentDir, 'packs', 'copy')
  cpSync(EXAMPLE_PACK_DIR, packDir, { recursive: true })
  server = await startServer(testConfig({ contentDir, studioPassword: PASSWORD }), {
    log: silentLog,
    handleSignals: false,
  })
  base = `http://127.0.0.1:${server.port}`
})

afterAll(async () => {
  await server.shutdown()
})

type Row = { item: { id: string; type: string; explanation: string }; disabled: boolean }
type ItemsJson = { items: Row[]; slides: { index: number; image: string }[] }
type Round = { modeId: string; itemIds: string[]; reason: { key: string } }
type PreviewJson = { seed: number; rounds: Round[]; warnings: string[] }

const getItems = async () =>
  (await (await fetch(`${base}/api/packs/copy/items`)).json()) as ItemsJson
const override = (body: unknown, headers: Record<string, string> = {}) =>
  fetch(`${base}/api/packs/copy/overrides`, {
    method: 'POST',
    headers: { ...JSON_HEADERS, ...headers },
    body: JSON.stringify(body),
  })
const preview = async (seed: number) => {
  const res = await fetch(`${base}/api/plan-preview`, {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify({
      packSlug: 'copy',
      setup: { kind: 'auto', durationMin: 12 },
      playerCount: 6,
      seed,
    }),
  })
  expect(res.status).toBe(200)
  return (await res.json()) as PreviewJson
}

describe('pack items API', () => {
  it('lists items with flags and slide thumbnails', async () => {
    const body = await getItems()
    expect(body.items.length).toBeGreaterThan(10)
    expect(body.items.every((r) => !r.disabled)).toBe(true)
    expect(body.slides[0]?.image).toMatch(/\.webp$/)
  })

  it('requires the Studio password for proxied requests', async () => {
    const proxied = { 'x-forwarded-for': '203.0.113.7' }
    expect((await fetch(`${base}/api/packs/copy/items`, { headers: proxied })).status).toBe(401)
    expect((await override({ itemId: 'mcq-001', status: 'disabled' }, proxied)).status).toBe(401)
    const res = await fetch(`${base}/api/plan-preview`, {
      method: 'POST',
      headers: { ...JSON_HEADERS, ...proxied },
      body: JSON.stringify({ packSlug: 'copy' }),
    })
    expect(res.status).toBe(401)
  })

  it('refuses cross-site writes (CSRF)', async () => {
    const res = await override(
      { itemId: 'mcq-001', status: 'disabled' },
      { 'sec-fetch-site': 'cross-site' },
    )
    expect(res.status).toBe(403)
    expect(existsSync(join(packDir, 'overrides.json'))).toBe(false)
  })

  it('validates slug, body and item', async () => {
    expect((await fetch(`${base}/api/packs/NOPE/items`)).status).toBe(400)
    expect((await fetch(`${base}/api/packs/nope/items`)).status).toBe(404)
    expect((await override({ itemId: 'mcq-001', status: 'gone' })).status).toBe(400)
    expect((await override({ itemId: 'mcq-001', patch: { options: ['a'] } })).status).toBe(400)
    expect((await override({ itemId: '../x', status: 'disabled' })).status).toBe(400)
    expect((await override({ itemId: 'mcq-999', status: 'disabled' })).status).toBe(404)
    // too long for the item's schema (mcq prompt <= 120)
    expect((await override({ itemId: 'mcq-001', patch: { prompt: 'x'.repeat(200) } })).status).toBe(
      400,
    )
    const plan = await fetch(`${base}/api/plan-preview`, {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({ packSlug: 'copy', setup: { kind: 'nope' } }),
    })
    expect(plan.status).toBe(400)
    expect(existsSync(join(packDir, 'overrides.json'))).toBe(false)
  })

  it('round-trips an edit and leaves the AI file untouched', async () => {
    const before = readFileSync(join(packDir, 'items', 'mcq.json'), 'utf8')
    const res = await override({ itemId: 'mcq-001', patch: { explanation: 'Edited by me.' } })
    expect(res.status).toBe(200)
    const row = (await getItems()).items.find((r) => r.item.id === 'mcq-001')
    expect(row?.item.explanation).toBe('Edited by me.')
    expect(readFileSync(join(packDir, 'items', 'mcq.json'), 'utf8')).toBe(before)
    const doc = JSON.parse(readFileSync(join(packDir, 'overrides.json'), 'utf8'))
    expect(doc.items['mcq-001'].patch).toEqual({ explanation: 'Edited by me.' })
    // null removes the edit again; an empty override entry disappears
    expect((await override({ itemId: 'mcq-001', patch: null })).status).toBe(200)
    const doc2 = JSON.parse(readFileSync(join(packDir, 'overrides.json'), 'utf8'))
    expect(doc2.items['mcq-001']).toBeUndefined()
  })

  it('a disabled item is never planned nor in a started session', async () => {
    const seed = 7
    const planned = (await preview(seed)).rounds.flatMap((r) => r.itemIds)
    expect(planned.length).toBeGreaterThan(0)
    const victim = planned[0] ?? ''
    const prefix = victim.replace(/-\d+$/, '')
    expect(prefix).not.toBe('')

    const res = await override({ itemId: victim, status: 'disabled' })
    expect(res.status).toBe(200)
    const row = (await getItems()).items.find((r) => r.item.id === victim)
    expect(row?.disabled).toBe(true)

    for (const s of [seed, 1, 2, 3, 4]) {
      const result = await preview(s)
      expect(result.rounds.flatMap((r) => r.itemIds)).not.toContain(victim)
      expect(result.rounds.every((r) => r.reason.key.startsWith('director.reason.'))).toBe(true)
    }

    const created = await fetch(`${base}/api/sessions`, {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({ packSlug: 'copy', setup: { kind: 'auto', durationMin: 12 } }),
    })
    expect(created.status).toBe(201)
    const { code } = (await created.json()) as { code: string }
    const room = matchMaker.getLocalRoomById(code) as unknown as {
      pack: { items: { id: string }[] }
    }
    expect(room.pack.items.some((i) => i.id === victim)).toBe(false)

    // enabling brings it back
    expect((await override({ itemId: victim, status: 'active' })).status).toBe(200)
    expect((await getItems()).items.find((r) => r.item.id === victim)?.disabled).toBe(false)
  })
})

describe('applyOverrideChange', () => {
  const now = '2026-01-01T00:00:00.000Z'
  const parse = (v: unknown) => overrideBodySchema.parse(v)

  it('sets status and patch independently and drops empty entries', () => {
    const a = applyOverrideChange(null, parse({ itemId: 'mcq-001', status: 'disabled' }), now)
    expect(a.items['mcq-001']).toEqual({ status: 'disabled', editedAt: now })
    const b = applyOverrideChange(a, parse({ itemId: 'mcq-001', patch: { prompt: 'Hi' } }), now)
    expect(b.items['mcq-001']).toMatchObject({ status: 'disabled', patch: { prompt: 'Hi' } })
    const c = applyOverrideChange(b, parse({ itemId: 'mcq-001', status: 'active' }), now)
    expect(c.items['mcq-001']).toMatchObject({ patch: { prompt: 'Hi' } })
    expect(c.items['mcq-001']?.status).toBe('active')
    const d = applyOverrideChange(c, parse({ itemId: 'mcq-001', patch: {} }), now)
    expect(d.items).toEqual({})
  })

  it('keeps other items and manual items', () => {
    const a = applyOverrideChange(null, parse({ itemId: 'tf-001', status: 'disabled' }), now)
    const b = applyOverrideChange(a, parse({ itemId: 'mcq-002', status: 'disabled' }), now)
    expect(Object.keys(b.items).sort()).toEqual(['mcq-002', 'tf-001'])
    expect(b.manualItems).toEqual([])
  })

  it('rejects fields that are not editable text', () => {
    expect(
      overrideBodySchema.safeParse({ itemId: 'mcq-001', patch: { correctIndex: 1 } }).success,
    ).toBe(false)
  })
})
