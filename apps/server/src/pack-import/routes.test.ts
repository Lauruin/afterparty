import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { createServer, request, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { loadPack, validatePack } from '@afterparty/pack-schema'
import { strToU8, unzipSync, zipSync } from 'fflate'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { SessionTickets } from '../game/sessions.ts'
import { createHttpHandler } from '../http.ts'
import type { Logger } from '../log.ts'
import { PackStore } from '../packs.ts'
import { type RunningServer, startServer } from '../server.ts'
import { EXAMPLE_PACK_DIR, silentLog, tempContentDir, testConfig } from '../test-helpers.ts'
import { createImportRoutes } from './routes.ts'

const PASSWORD = 'open sesame'
const SECRET_MARK = 'sk-ant-api03-IMPORTED-SECRET'

const logged: string[] = []
const recordingLog: Logger = {
  debug: (m, d) => void logged.push(`${m} ${JSON.stringify(d ?? {})}`),
  info: (m, d) => void logged.push(`${m} ${JSON.stringify(d ?? {})}`),
  warn: (m, d) => void logged.push(`${m} ${JSON.stringify(d ?? {})}`),
  error: (m, d) => void logged.push(`${m} ${JSON.stringify(d ?? {})}`),
}

type Report = {
  ok: boolean
  committed: boolean
  errors: { code: string; message: string; file?: string }[]
  warnings: { code: string; message: string }[]
  stats: { itemCount: number } | null
  accepted: string[]
  ignored: string[]
}

let server: RunningServer
let base: string
let contentDir: string
let packsDir: string

/** A deck draft: only ingest.json + slides of the example pack, as an upload leaves it. */
function makeDeck(slug: string): string {
  const dir = join(packsDir, slug)
  mkdirSync(dir, { recursive: true })
  cpSync(join(EXAMPLE_PACK_DIR, 'ingest.json'), join(dir, 'ingest.json'))
  cpSync(join(EXAMPLE_PACK_DIR, 'slides'), join(dir, 'slides'), { recursive: true })
  return dir
}

/** The example pack as an agent would send it, with deliberately wrong deck fields. */
function examplePack(): Record<string, unknown> {
  const pack = JSON.parse(readFileSync(join(EXAMPLE_PACK_DIR, 'pack.json'), 'utf8'))
  pack.meta.slug = 'something-else'
  pack.meta.pdfSha256 = '0'.repeat(64)
  pack.meta.createdAt = 'last tuesday'
  pack.meta.sourceFile = '/home/someone/deck.pdf'
  pack.meta.generator = { by: 'agent', model: 'some-model', guideVersion: 1 }
  return pack
}

const ITEM_FILES = readdirSync(join(EXAMPLE_PACK_DIR, 'items')).sort()

function exampleItems(): Record<string, unknown[]> {
  const out: Record<string, unknown[]> = {}
  for (const f of ITEM_FILES) {
    const items = JSON.parse(readFileSync(join(EXAMPLE_PACK_DIR, 'items', f), 'utf8'))
    // The importer fills a missing origin.
    for (const it of items) delete it.origin
    out[f.replace(/\.json$/, '')] = items
  }
  return out
}

function exampleFiles(prefix = 'my-pack/'): { name: string; text: string }[] {
  const items = exampleItems()
  return [
    { name: `${prefix}pack.json`, text: JSON.stringify(examplePack()) },
    ...Object.entries(items).map(([t, list]) => ({
      name: `${prefix}items/${t}.json`,
      text: JSON.stringify(list),
    })),
  ]
}

const proxied = { 'x-forwarded-for': '203.0.113.7' }
const auth = {
  ...proxied,
  authorization: `Basic ${Buffer.from(`s:${PASSWORD}`).toString('base64')}`,
}

const post = (
  query: string,
  body: string | Uint8Array,
  type: string,
  headers: Record<string, string> = {},
) =>
  fetch(`${base}/api/import?${query}`, {
    method: 'POST',
    headers: { 'content-type': type, ...headers },
    body,
  })
const postJson = (query: string, body: unknown, headers: Record<string, string> = {}) =>
  post(query, JSON.stringify(body), 'application/json', headers)
const report = async (res: Response) => {
  expect(res.status).toBe(200)
  return (await res.json()) as Report
}

beforeAll(async () => {
  contentDir = tempContentDir()
  packsDir = join(contentDir, 'packs')
  server = await startServer(testConfig({ contentDir, studioPassword: PASSWORD }), {
    log: recordingLog,
    handleSignals: false,
    packImport: { rateLimit: { capacity: 1000, perSecond: 100 } },
  })
  base = `http://127.0.0.1:${server.port}`
})

afterAll(async () => {
  await server.shutdown()
  rmSync(contentDir, { recursive: true, force: true })
})

const stagingLeft = () => readdirSync(packsDir).filter((n) => n.startsWith('.'))

describe('pack import routes', () => {
  it('need the Studio auth', async () => {
    makeDeck('auth-deck')
    for (const path of ['decks', 'prompt', 'bundle/auth-deck']) {
      expect((await fetch(`${base}/api/import/${path}`, { headers: proxied })).status).toBe(401)
    }
    expect((await postJson('slug=auth-deck', { files: [] }, proxied)).status).toBe(401)
    expect((await fetch(`${base}/api/import/decks`, { headers: auth })).status).toBe(200)
    // Cross-site POSTs are refused even from this computer.
    const cross = await postJson('slug=auth-deck', { files: [] }, { origin: 'https://evil.test' })
    expect(cross.status).toBe(403)
  })

  it('lists every deck with a valid ingest.json, drafts and packs', async () => {
    makeDeck('list-deck')
    mkdirSync(join(packsDir, '.import-leftover'), { recursive: true })
    mkdirSync(join(packsDir, 'broken'), { recursive: true })
    writeFileSync(join(packsDir, 'broken', 'ingest.json'), '{')
    const { decks } = (await (await fetch(`${base}/api/import/decks`)).json()) as {
      decks: { slug: string; hasPack: boolean; pageCount: number; sourceFile: string }[]
    }
    const slugs = decks.map((d) => d.slug)
    expect(slugs).toEqual([...slugs].sort())
    expect(decks.find((d) => d.slug === 'bike-gears')).toMatchObject({ hasPack: true })
    expect(decks.find((d) => d.slug === 'list-deck')).toMatchObject({
      hasPack: false,
      pageCount: 14,
    })
    expect(slugs).not.toContain('broken')
    expect(slugs).not.toContain('.import-leftover')
    rmSync(join(packsDir, '.import-leftover'), { recursive: true })
  })

  it('builds the agent prompt with and without a deck', async () => {
    const get = async (q: string) =>
      (await (await fetch(`${base}/api/import/prompt${q}`)).json()) as {
        prompt: string
        guideVersion: number
      }
    const generic = await get('')
    expect(generic.guideVersion).toBeGreaterThanOrEqual(1)
    expect(generic.prompt).toContain('<slug>/pack.json')
    expect(generic.prompt).not.toContain('- Slug:')
    const deck = await get('?slug=list-deck')
    expect(deck.prompt).toContain('- Slug: `list-deck`')
    expect(deck.prompt).toContain('- Slides: 14')
    expect((await get('?slug=..%2Fetc')).prompt).toBe(generic.prompt)
    expect((await get('?slug=no-such-deck')).prompt).toBe(generic.prompt)
    expect(generic.prompt).not.toContain(contentDir)
  })

  it('downloads the deck bundle as a zip', async () => {
    const res = await fetch(`${base}/api/import/bundle/list-deck`)
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('application/zip')
    expect(res.headers.get('content-disposition')).toBe(
      'attachment; filename="afterparty-deck-list-deck.zip"',
    )
    expect(res.headers.get('x-content-type-options')).toBe('nosniff')
    const files = unzipSync(new Uint8Array(await res.arrayBuffer()))
    const names = Object.keys(files).sort()
    expect(names[0]).toBe('list-deck/README.txt')
    expect(names[1]).toBe('list-deck/ingest.json')
    expect(names.filter((n) => n.startsWith('list-deck/slides/'))).toHaveLength(14)
    expect(names).toContain('list-deck/slides/001.png')
    expect(names.some((n) => n.endsWith('.webp'))).toBe(false)
    const png = readFileSync(join(EXAMPLE_PACK_DIR, 'slides', '001.png'))
    expect(Buffer.from(files['list-deck/slides/001.png'] as Uint8Array).equals(png)).toBe(true)
    expect(Buffer.from(files['list-deck/ingest.json'] as Uint8Array).toString()).toBe(
      readFileSync(join(EXAMPLE_PACK_DIR, 'ingest.json'), 'utf8'),
    )
    const head = await fetch(`${base}/api/import/bundle/list-deck`, { method: 'HEAD' })
    expect(head.status).toBe(200)
    expect((await fetch(`${base}/api/import/bundle/no-such-deck`)).status).toBe(404)
    expect((await fetch(`${base}/api/import/bundle/..%2Fbike-gears`)).status).toBe(404)
  })

  it('refuses a bundle whose ingest.json points outside the slides folder', async () => {
    const dir = makeDeck('evil-deck')
    const ingest = JSON.parse(readFileSync(join(dir, 'ingest.json'), 'utf8'))
    for (const image of ['slides/../../bike-gears/pack.json', '../pack.json', '/etc/passwd']) {
      ingest.pages[0].image = image
      writeFileSync(join(dir, 'ingest.json'), JSON.stringify(ingest))
      expect((await fetch(`${base}/api/import/bundle/evil-deck`)).status).toBe(422)
    }
    // A slide that is a link to a file elsewhere is refused as well.
    ingest.pages[0].image = 'slides/001.png'
    writeFileSync(join(dir, 'ingest.json'), JSON.stringify(ingest))
    rmSync(join(dir, 'slides', '001.png'))
    writeFileSync(join(contentDir, 'outside.png'), 'secret')
    symlinkSync(join(contentDir, 'outside.png'), join(dir, 'slides', '001.png'))
    expect((await fetch(`${base}/api/import/bundle/evil-deck`)).status).toBe(422)
  })

  it('refuses bad requests: type, query, body, unknown deck, existing or linked pack', async () => {
    makeDeck('bad-deck')
    expect((await post('slug=bad-deck', '{}', 'text/plain')).status).toBe(415)
    expect((await post('slug=bad-deck', 'a=b', 'application/x-www-form-urlencoded')).status).toBe(
      415,
    )
    expect((await postJson('slug=..%2Fetc', { files: [] })).status).toBe(400)
    expect((await postJson('slug=bad-deck&evil=1', { files: [] })).status).toBe(400)
    expect((await postJson('slug=bad-deck&commit=yes', { files: [] })).status).toBe(400)
    expect((await postJson('slug=bad-deck', { files: [] })).status).toBe(400)
    expect((await postJson('slug=bad-deck', { files: [{ name: 'a' }] })).status).toBe(400)
    expect(
      (await postJson('slug=bad-deck', { files: [{ name: 'a', text: '' }], extra: 1 })).status,
    ).toBe(400)
    expect((await post('slug=bad-deck', '{"files": [', 'application/json')).status).toBe(400)
    const tooMany = Array.from({ length: 61 }, (_, i) => ({ name: `f${i}.json`, text: '[]' }))
    expect((await postJson('slug=bad-deck', { files: tooMany })).status).toBe(400)
    expect((await postJson('slug=no-such-deck', { files: [] })).status).toBe(404)
    const exists = await postJson('slug=bike-gears', { files: [] })
    expect(exists.status).toBe(409)
    // bike-gears is a link to the committed example: never written through.
    expect((await postJson('slug=bike-gears&replace=1', { files: [] })).status).toBe(409)
    expect((await post('slug=bad-deck', 'not a zip at all', 'application/zip')).status).toBe(415)
    expect(stagingLeft()).toEqual([])
  })

  it('refuses bodies above the limits', async () => {
    const bigJson = JSON.stringify({ files: [{ name: 'pack.json', text: 'x'.repeat(6_500_000) }] })
    expect((await post('slug=bad-deck', bigJson, 'application/json')).status).toBe(413)
    const bigZip = new Uint8Array(13 * 1024 * 1024)
    bigZip.set([0x50, 0x4b, 3, 4])
    expect((await post('slug=bad-deck', bigZip, 'application/zip')).status).toBe(413)
    const many: Record<string, Uint8Array> = {}
    for (let i = 0; i < 81; i++) many[`x/f${i}.json`] = strToU8('[]')
    expect((await post('slug=bad-deck', zipSync(many), 'application/zip')).status).toBe(413)
    const bomb = zipSync({ 'items/mcq.json': new Uint8Array(5 * 1024 * 1024) }, { level: 9 })
    expect((await post('slug=bad-deck', bomb, 'application/octet-stream')).status).toBe(413)
    expect(existsSync(join(packsDir, 'bad-deck', 'pack.json'))).toBe(false)
    expect(stagingLeft()).toEqual([])
  })

  it('returns validation errors and writes nothing for an invalid pack', async () => {
    const dir = makeDeck('invalid-deck')
    const items = exampleItems()
    const mcq = items.mcq as Record<string, unknown>[]
    ;(mcq[0] as Record<string, unknown>).correctIndex = 9
    ;(mcq[1] as Record<string, unknown>).conceptIds = ['c-99']
    ;(mcq[2] as Record<string, unknown>).prompt = SECRET_MARK
    const files = [
      { name: 'pack.json', text: JSON.stringify(examplePack()) },
      { name: 'items/mcq.json', text: JSON.stringify(mcq) },
      { name: 'items/label.json', text: '[{"id": "lab-001", "__proto__": {"x": 1}}]' },
    ]
    const r1 = await report(await postJson('slug=invalid-deck&commit=1', { files }))
    expect(r1).toMatchObject({ ok: false, committed: false, stats: null })
    expect(r1.errors.map((e) => e.code)).toEqual(['unsafe-json'])

    const r2 = await report(
      await postJson('slug=invalid-deck&commit=1', { files: files.slice(0, 2) }),
    )
    expect(r2.ok).toBe(false)
    expect(r2.committed).toBe(false)
    expect(r2.errors.length).toBeGreaterThan(0)
    expect(r2.errors.some((e) => e.message.includes('c-99'))).toBe(true)
    expect(r2.accepted).toEqual(['pack.json', 'items/mcq.json'])
    expect(JSON.stringify(r2)).not.toContain(packsDir)
    expect(readdirSync(dir).sort()).toEqual(['ingest.json', 'slides'])
    expect(stagingLeft()).toEqual([])
    expect(logged.join('\n')).not.toContain(SECRET_MARK)
  })

  it('imports a pack from JSON files: normalised, valid, listed', async () => {
    const dir = makeDeck('json-deck')
    const dry = await report(await postJson('slug=json-deck', { files: exampleFiles() }))
    expect(dry).toMatchObject({ ok: true, committed: false, errors: [] })
    expect(existsSync(join(dir, 'pack.json'))).toBe(false)

    const files = [...exampleFiles(), { name: 'my-pack/notes.md', text: '# notes' }]
    const r = await report(await postJson('slug=json-deck&commit=1', { files }))
    expect(r).toMatchObject({ ok: true, committed: true, errors: [] })
    expect(r.stats?.itemCount).toBeGreaterThan(0)
    expect(r.ignored).toEqual(['my-pack/notes.md'])
    expect(r.accepted).toHaveLength(ITEM_FILES.length + 1)

    const pack = loadPack(dir)
    const ingest = JSON.parse(readFileSync(join(dir, 'ingest.json'), 'utf8'))
    expect(pack.pack.meta).toMatchObject({
      slug: 'json-deck',
      pdfSha256: ingest.pdfSha256,
      sourceFile: ingest.sourceFile,
      generator: { by: 'import', model: 'some-model', guideVersion: 1 },
    })
    expect(Date.now() - Date.parse(pack.pack.meta.createdAt)).toBeLessThan(60_000)
    expect(pack.items.every((i) => i.origin === 'ai')).toBe(true)
    expect(validatePack(dir).errors).toEqual([])
    expect(readFileSync(join(dir, 'review.md'), 'utf8')).toMatch(/Imported from an external agent/)
    expect(readdirSync(join(dir, 'items')).sort()).toEqual(ITEM_FILES)
    expect(stagingLeft()).toEqual([])

    const { packs } = (await (await fetch(`${base}/api/packs`)).json()) as {
      packs: { slug: string; title?: string; error?: string }[]
    }
    expect(packs.find((p) => p.slug === 'json-deck')).toMatchObject({ title: expect.any(String) })
    expect(logged.some((l) => l.startsWith('pack imported') && l.includes('json-deck'))).toBe(true)
  })

  it('replaces an existing pack from a zip: stale item files go, overrides stay', async () => {
    const dir = join(packsDir, 'json-deck')
    const overrides = JSON.stringify({
      schemaVersion: 1,
      items: { 'puz-001': { status: 'disabled', editedAt: '2026-01-01T00:00:00Z' } },
      manualItems: [],
    })
    writeFileSync(join(dir, 'overrides.json'), overrides)
    const items = exampleItems()
    const zip = zipSync({
      'json-deck/': {},
      'json-deck/pack.json': strToU8(JSON.stringify(examplePack())),
      ...Object.fromEntries(
        Object.entries(items)
          .filter(([t]) => t !== 'puzzle')
          .map(([t, list]) => [`json-deck/items/${t}.json`, strToU8(JSON.stringify(list))]),
      ),
      'json-deck/slides/001.png': new Uint8Array(4),
    })
    // Without replace=1 the existing pack is protected.
    expect((await post('slug=json-deck&commit=1', zip, 'application/zip')).status).toBe(409)
    const r = await report(await post('slug=json-deck&commit=1&replace=1', zip, 'application/zip'))
    expect(r.errors).toEqual([])
    expect(r.committed).toBe(true)
    expect(r.ignored).toEqual(['json-deck/slides/001.png'])
    expect(r.warnings.map((w) => w.code)).toContain('orphaned-override')
    expect(existsSync(join(dir, 'items', 'puzzle.json'))).toBe(false)
    expect(readFileSync(join(dir, 'overrides.json'), 'utf8')).toBe(overrides)
    expect(readFileSync(join(dir, 'ingest.json'), 'utf8')).toBe(
      readFileSync(join(EXAMPLE_PACK_DIR, 'ingest.json'), 'utf8'),
    )
    expect(loadPack(dir).items.some((i) => i.type === 'puzzle')).toBe(false)
  })

  it('imports the combined single-file form', async () => {
    const dir = makeDeck('combined-deck')
    const text = JSON.stringify({ pack: examplePack(), items: exampleItems() })
    const r = await report(
      await postJson('slug=combined-deck&commit=1', { files: [{ name: 'answer.json', text }] }),
    )
    expect(r).toMatchObject({ ok: true, committed: true, accepted: ['answer.json'] })
    expect(validatePack(dir).errors).toEqual([])
    expect(loadPack(dir).pack.meta.slug).toBe('combined-deck')
  })

  it('runs one import per pack at a time', async () => {
    makeDeck('lock-deck')
    const body = JSON.stringify({ files: exampleFiles() })
    const first = new Promise<number>((resolve, reject) => {
      const req = request(
        `${base}/api/import?slug=lock-deck`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'content-length': Buffer.byteLength(body),
          },
        },
        (res) => {
          res.resume()
          resolve(res.statusCode ?? 0)
        },
      )
      req.on('error', reject)
      req.write(body.slice(0, 10))
      setTimeout(async () => {
        const second = await postJson('slug=lock-deck', { files: exampleFiles() })
        expect(second.status).toBe(409)
        req.end(body.slice(10))
      }, 50)
    })
    expect(await first).toBe(200)
    // The lock is released afterwards.
    expect((await postJson('slug=lock-deck', { files: exampleFiles() })).status).toBe(200)
  })
})

describe('pack import under attack', () => {
  /** Sends headers and a first slice of a big declared body, resolves with the early answer. */
  const partialPost = (query: string, headers: Record<string, string>, declared: number) =>
    new Promise<{ status: number; connection: string | undefined; ms: number }>(
      (resolve, reject) => {
        const t = Date.now()
        const req = request(
          `${base}/api/import?${query}`,
          {
            method: 'POST',
            headers: { 'content-type': 'application/json', 'content-length': declared, ...headers },
          },
          (res) => {
            res.resume()
            resolve({
              status: res.statusCode ?? 0,
              connection: res.headers.connection,
              ms: Date.now() - t,
            })
            req.destroy()
          },
        )
        req.on('error', (e) => (req.destroyed ? undefined : reject(e)))
        req.write('{"files": [')
      },
    )

  it('answers refusals before the body arrives and closes the connection', async () => {
    makeDeck('early-deck')
    for (const [query, headers, status] of [
      ['slug=bike-gears', {}, 409],
      ['slug=early-deck', proxied, 401],
      ['slug=early-deck', { 'sec-fetch-site': 'cross-site' }, 403],
      ['slug=early-deck', { origin: 'null' }, 403],
      ['slug=no-such-deck', {}, 404],
      ['slug=early-deck', {}, 413],
    ] as const) {
      const declared = status === 413 ? 7 * 1024 * 1024 : 5 * 1024 * 1024
      const r = await partialPost(query, headers, declared)
      expect(r.status).toBe(status)
      expect(r.connection).toBe('close')
      expect(r.ms).toBeLessThan(2000)
    }
    expect(stagingLeft()).toEqual([])
  })

  it('releases the per-pack lock when the client leaves mid-body', async () => {
    makeDeck('gone-deck')
    const req = request(`${base}/api/import?slug=gone-deck`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'content-length': 1_000_000 },
    })
    req.on('error', () => undefined)
    req.write('{"files": [')
    await new Promise((r) => setTimeout(r, 100))
    expect((await postJson('slug=gone-deck', { files: exampleFiles() })).status).toBe(409)
    req.destroy()
    await new Promise((r) => setTimeout(r, 100))
    expect((await postJson('slug=gone-deck', { files: exampleFiles() })).status).toBe(200)
    expect(stagingLeft()).toEqual([])
  })

  it('refuses slug tricks', async () => {
    makeDeck('trick-deck')
    for (const slug of ['Trick-deck', 'tr%C3%AFck-deck', '%2e%2e', 'a%2Fb', 'trick-deck%00', '']) {
      expect((await postJson(`slug=${slug}`, { files: exampleFiles() })).status).toBe(400)
    }
    expect((await fetch(`${base}/api/import/bundle/TRICK-DECK`)).status).toBe(404)
    expect((await fetch(`${base}/api/import/bundle/trick-deck%2F..`)).status).toBe(404)
  })

  it('stops prompts too long for the duplicate check before validating', async () => {
    const dir = makeDeck('slow-deck')
    const long = `${SECRET_MARK} ${'x'.repeat(30_000)}`
    const odd = (n: number) => ({
      id: `odd-00${n}`,
      type: 'oddOneOut',
      conceptIds: ['c-01'],
      difficulty: 1,
      bloom: 'remember',
      slideRefs: [1],
      evidence: [{ slide: 1, visual: 'x' }],
      explanation: 'x',
      prompt: long,
      options: ['a', 'b', 'c', 'd'],
      oddIndex: 0,
      reason: 'r',
    })
    const files = [
      ...exampleFiles().filter((f) => !f.name.endsWith('oddOneOut.json')),
      { name: 'items/oddOneOut.json', text: JSON.stringify([odd(1), odd(2)]) },
    ]
    const t = Date.now()
    const r = await report(await postJson('slug=slow-deck&commit=1', { files }))
    expect(Date.now() - t).toBeLessThan(3000)
    expect(r).toMatchObject({ ok: false, committed: false, stats: null })
    expect(r.errors.map((e) => e.code)).toEqual(['import-too-large'])
    expect(readdirSync(dir).sort()).toEqual(['ingest.json', 'slides'])
    expect(stagingLeft()).toEqual([])
    expect(logged.join('\n')).not.toContain(SECRET_MARK)
  })

  it('reports a zip entry listed twice instead of silently taking one', async () => {
    makeDeck('twice-deck')
    // fflate cannot write the same name twice: write two zips and splice the second entry in by
    // renaming it to the first name (same length).
    const zip = zipSync({ 'pack.json': strToU8('{"a":1}'), 'pack.jsoX': strToU8('{"a":2}') })
    const buf = Buffer.from(zip)
    let at = buf.indexOf('pack.jsoX')
    while (at !== -1) {
      buf.write('pack.json', at)
      at = buf.indexOf('pack.jsoX', at + 1)
    }
    const r = await report(await post('slug=twice-deck', buf, 'application/zip'))
    expect(r.errors.map((e) => e.code)).toEqual(['import-duplicate'])
  })

  it('tells why a lone answer file was not used', async () => {
    makeDeck('answer-deck')
    const text = `${JSON.stringify({ pack: examplePack(), items: exampleItems() }).slice(0, -1)},}`
    const r = await report(
      await postJson('slug=answer-deck', { files: [{ name: 'answer.json', text }] }),
    )
    expect(r.errors.map((e) => e.code)).toEqual(['invalid-json', 'import-no-files'])
    expect(r.errors[0]?.message).toMatch(/^answer\.json: invalid JSON/)
    expect(r.errors[0]?.message).not.toContain('bike')
  })

  it('refuses prototype keys anywhere in pack.json', async () => {
    makeDeck('proto-deck')
    for (const key of ['__proto__', 'constructor', 'prototype']) {
      const text = JSON.stringify(examplePack()).replace('"meta":{', `"meta":{"${key}":{"x":1},`)
      const r = await report(
        await postJson('slug=proto-deck', { files: [{ name: 'pack.json', text }] }),
      )
      expect(r.errors.map((e) => e.code)).toEqual(['unsafe-json'])
    }
    expect(({} as Record<string, unknown>).x).toBeUndefined()
  })

  it('never writes through a linked items folder', async () => {
    const dir = makeDeck('linked-items-deck')
    const elsewhere = join(contentDir, 'elsewhere-items')
    mkdirSync(elsewhere, { recursive: true })
    symlinkSync(elsewhere, join(dir, 'items'))
    const res = await postJson('slug=linked-items-deck&commit=1', { files: exampleFiles() })
    expect(res.status).toBe(409)
    expect(readdirSync(elsewhere)).toEqual([])
    expect(existsSync(join(dir, 'pack.json'))).toBe(false)
  })
})

describe('pack import limits on a bare handler', () => {
  let http: Server
  let url: string
  let busy = false
  let dir: string

  beforeAll(async () => {
    dir = tempContentDir()
    const packs = join(dir, 'packs')
    mkdirSync(join(packs, 'deck'))
    cpSync(join(EXAMPLE_PACK_DIR, 'ingest.json'), join(packs, 'deck', 'ingest.json'))
    const handler = createHttpHandler({
      version: 'test',
      packs: new PackStore(packs),
      tickets: new SessionTickets(),
      studioPassword: undefined,
      webDistDir: join(dir, 'none'),
      sessionsDir: null,
      joinBase: () => ({ base: 'http://localhost', loopbackOnly: true }),
      log: silentLog,
      extraRoutes: createImportRoutes({
        packsDir: packs,
        studioPassword: undefined,
        log: silentLog,
        isBusy: () => busy,
        rateLimit: { capacity: 3, perSecond: 0 },
      }),
    })
    http = createServer((req, res) => void handler(req, res, () => res.end()))
    await new Promise<void>((r) => http.listen(0, '127.0.0.1', r))
    url = `http://127.0.0.1:${(http.address() as AddressInfo).port}/api/import?slug=deck`
  })

  afterAll(async () => {
    await new Promise((r) => http.close(r))
    rmSync(dir, { recursive: true, force: true })
  })

  it('refuses while a generation job uses the pack, then rate-limits', async () => {
    const send = () =>
      fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ files: [{ name: 'x.txt', text: '' }] }),
      })
    busy = true
    expect((await send()).status).toBe(409)
    busy = false
    const ok = (await (await send()).json()) as Report
    expect(ok.errors.map((e) => e.code)).toEqual(['import-no-files'])
    expect((await send()).status).toBe(200)
    expect((await send()).status).toBe(429)
  })
})
