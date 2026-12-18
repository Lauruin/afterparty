import { existsSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { emptyPack, type SpritePack } from '@afterparty/sprites'
import { matchMaker } from '@colyseus/core'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { type RunningServer, startServer } from './server.ts'
import { MAX_SPRITE_BODY_BYTES, SpriteStore } from './sprites.ts'
import { silentLog, tempContentDir, testConfig } from './test-helpers.ts'

const tempDir = () => mkdtempSync(join(tmpdir(), 'afterparty-sprites-'))
const pack = (id = 'robo', name = 'Robo'): SpritePack => emptyPack(id, name, 16)

describe('SpriteStore', () => {
  it('round-trips a pack and stamps updatedAt', () => {
    const store = new SpriteStore(join(tempDir(), 'nested', 'sprites'))
    expect(store.get('robo')).toBeNull()
    const saved = store.put(pack())
    expect(Date.parse(saved.updatedAt ?? '')).not.toBeNaN()
    expect(store.get('robo')).toEqual(saved)
    expect(store.updatedAt('robo')).not.toBeNull()
    expect(store.updatedAt('nope')).toBeNull()
  })

  it('writes atomically: no temp files are left and a failed write keeps the old pack', () => {
    const dir = tempDir()
    const store = new SpriteStore(dir)
    const first = store.put(pack())
    store.put({ ...pack(), name: 'Robo 2' })
    expect(readdirSync(dir)).toEqual(['robo.json'])
    expect(store.get('robo')?.name).toBe('Robo 2')
    // An invalid pack is refused before anything is written.
    expect(() => store.put({ ...pack(), fps: 99 })).toThrow()
    expect(store.get('robo')?.name).toBe('Robo 2')
    expect(readdirSync(dir)).toEqual(['robo.json'])
    expect(first.id).toBe('robo')
  })

  it('refuses invalid ids and path traversal', () => {
    const root = tempDir()
    const dir = join(root, 'sprites')
    mkdirSync(dir)
    writeFileSync(join(root, 'secret.json'), JSON.stringify(pack('secret')))
    const store = new SpriteStore(dir)
    for (const id of ['../secret', '..', '', 'A', 'a b', 'a/b', 'x'.repeat(41), '..%2Fsecret']) {
      expect(store.get(id)).toBeNull()
      expect(store.remove(id)).toBe(false)
      expect(store.updatedAt(id)).toBeNull()
      expect(store.has(id)).toBe(false)
    }
    expect(() => store.put({ ...pack(), id: '../evil' })).toThrow()
    expect(existsSync(join(root, 'evil.json'))).toBe(false)
    expect(existsSync(join(root, 'secret.json'))).toBe(true)
  })

  it('lists summaries and skips broken or mismatched files', () => {
    const dir = tempDir()
    const store = new SpriteStore(dir)
    expect(store.list()).toEqual([])
    store.put(pack('a-pack', 'A'))
    store.put({
      ...pack('b-pack', 'B'),
      animations: { idle: pack().animations.idle.concat(pack().animations.idle) },
    })
    writeFileSync(join(dir, 'broken.json'), '{nope')
    writeFileSync(join(dir, 'liar.json'), JSON.stringify(pack('other')))
    writeFileSync(join(dir, 'notes.txt'), 'x')
    const list = store.list()
    expect(list.map((s) => s.id).sort()).toEqual(['a-pack', 'b-pack'])
    const b = list.find((s) => s.id === 'b-pack')
    expect(b).toMatchObject({ name: 'B', size: 16, frameCount: 2 })
    expect(b?.thumb).toBe(pack().animations.idle[0])
    expect(Date.parse(b?.updatedAt ?? '')).not.toBeNaN()
  })

  it('removes a pack', () => {
    const dir = tempDir()
    const store = new SpriteStore(dir)
    store.put(pack())
    expect(store.remove('robo')).toBe(true)
    expect(store.remove('robo')).toBe(false)
    expect(store.get('robo')).toBeNull()
  })
})

describe('sprite routes and the session setting', () => {
  let server: RunningServer
  let base: string
  let contentDir: string
  const PASSWORD = 'open sesame'
  const proxied = { 'x-forwarded-for': '203.0.113.7' }
  const basic = { authorization: `Basic ${Buffer.from(`studio:${PASSWORD}`).toString('base64')}` }
  const asJson = { 'content-type': 'application/json' }

  beforeAll(async () => {
    contentDir = tempContentDir()
    server = await startServer(testConfig({ contentDir, studioPassword: PASSWORD }), {
      log: silentLog,
      handleSignals: false,
    })
    base = `http://127.0.0.1:${server.port}`
  })
  afterAll(async () => {
    await server.shutdown()
  })

  const put = (id: string, body: unknown, headers: Record<string, string> = {}) =>
    fetch(`${base}/api/sprites/${id}`, {
      method: 'PUT',
      headers: { ...asJson, ...headers },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    })

  it('stores under <contentDir>/sprites and serves the list, one pack and deletes', async () => {
    const res = await put('robo', pack())
    expect(res.status).toBe(200)
    const saved = (await res.json()) as SpritePack
    expect(saved.updatedAt).toBeTruthy()
    expect(existsSync(join(contentDir, 'sprites', 'robo.json'))).toBe(true)

    const list = await fetch(`${base}/api/sprites`)
    expect(list.status).toBe(200)
    const body = (await list.json()) as { sprites: { id: string; thumb: string | null }[] }
    expect(body.sprites.map((s) => s.id)).toEqual(['robo'])

    const one = await fetch(`${base}/api/sprites/robo`)
    expect(one.status).toBe(200)
    expect(one.headers.get('cache-control')).toBe('no-cache')
    expect(await one.json()).toEqual(saved)

    expect((await fetch(`${base}/api/sprites/robo`, { method: 'DELETE' })).status).toBe(200)
    expect((await fetch(`${base}/api/sprites/robo`, { method: 'DELETE' })).status).toBe(404)
    expect((await fetch(`${base}/api/sprites/robo`)).status).toBe(404)
  })

  it('keeps list, save and delete behind the Studio password but reading one is public', async () => {
    await put('pub', pack('pub', 'Pub'))
    expect((await fetch(`${base}/api/sprites`, { headers: proxied })).status).toBe(401)
    expect((await put('pub', pack('pub'), proxied)).status).toBe(401)
    expect(
      (await fetch(`${base}/api/sprites/pub`, { method: 'DELETE', headers: proxied })).status,
    ).toBe(401)
    expect((await fetch(`${base}/api/sprites/pub`, { headers: proxied })).status).toBe(200)
    expect((await fetch(`${base}/api/sprites`, { headers: { ...proxied, ...basic } })).status).toBe(
      200,
    )
    expect((await put('pub', pack('pub'), { ...proxied, ...basic })).status).toBe(200)
  })

  it('validates the body, the id and the size', async () => {
    expect((await put('robo', { nope: true })).status).toBe(400)
    expect((await put('robo', '{bad')).status).toBe(400)
    expect((await put('robo', pack('other'))).status).toBe(400) // id mismatch
    expect(
      (await put('robo', { ...pack(), animations: { idle: ['data:text/plain;base64,AAAA'] } }))
        .status,
    ).toBe(400)
    expect((await put('Bad_Id', pack())).status).toBe(400)
    expect((await fetch(`${base}/api/sprites/..%2F..%2Fpacks`)).status).toBe(400)
    expect((await fetch(`${base}/api/sprites/Bad_Id`)).status).toBe(400)
    const wrongType = await fetch(`${base}/api/sprites/robo`, {
      method: 'PUT',
      headers: { 'content-type': 'text/plain' },
      body: JSON.stringify(pack()),
    })
    expect(wrongType.status).toBe(415)
    const huge = await put(
      'robo',
      JSON.stringify({ ...pack(), pad: 'x'.repeat(MAX_SPRITE_BODY_BYTES) }),
    )
    expect(huge.status).toBe(413)
    expect(existsSync(join(contentDir, 'sprites', 'robo.json'))).toBe(false)
  })

  describe('session setting', () => {
    const create = async (settings: Record<string, unknown>) => {
      const res = await fetch(`${base}/api/sessions`, {
        method: 'POST',
        headers: asJson,
        body: JSON.stringify({ packSlug: 'bike-gears', setup: { kind: 'auto', settings } }),
      })
      return res
    }
    const stateOf = (code: string) =>
      (matchMaker.getLocalRoomById(code) as unknown as { state: { spritePack: string } }).state

    it('copies an existing pack into the room state', async () => {
      await put('crew', pack('crew', 'Crew'))
      const res = await create({ spritePack: 'crew' })
      expect(res.status).toBe(201)
      const { code } = (await res.json()) as { code: string }
      expect(stateOf(code).spritePack).toBe('crew')
    })

    it('falls back to none for unknown packs, empty or missing settings', async () => {
      for (const settings of [{ spritePack: 'ghost' }, { spritePack: '' }, {}]) {
        const res = await create(settings)
        expect(res.status).toBe(201)
        const { code } = (await res.json()) as { code: string }
        expect(stateOf(code).spritePack).toBe('')
      }
    })

    it('rejects a malformed id', async () => {
      expect((await create({ spritePack: '../x' })).status).toBe(400)
      expect((await create({ spritePack: 5 })).status).toBe(400)
    })
  })
})
