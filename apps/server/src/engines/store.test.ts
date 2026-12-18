import { mkdtempSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import type { SaveBody } from './schema.ts'
import { createEngineStore, EngineStoreError } from './store.ts'

const base: SaveBody = {
  name: 'Ollama at home',
  kind: 'ollama',
  baseUrl: 'http://localhost:11434',
  model: 'qwen3-vl:8b',
}

let file: string
beforeEach(() => {
  file = join(mkdtempSync(join(tmpdir(), 'ap-engines-')), 'sub', 'engines.json')
})

describe('engine store', () => {
  it('starts empty, saves, reads back and keeps the file private', async () => {
    const store = createEngineStore(file)
    expect(store.list()).toEqual([])
    const e = await store.save({ ...base, apiKey: 'key-123456' })
    expect(e.id).toMatch(/^[a-f0-9]{12}$/)
    expect(store.get(e.id)).toEqual(e)
    expect(createEngineStore(file).list()).toEqual([e])
    expect(statSync(file).mode & 0o777).toBe(0o600)
  })

  it('updates in place and keeps the key while the address is unchanged', async () => {
    const store = createEngineStore(file)
    const e = await store.save({ ...base, apiKey: 'key-123456' })
    const u = await store.save({
      ...base,
      id: e.id,
      model: 'other:7b',
      baseUrl: 'http://localhost:11434/',
    })
    expect(store.list()).toHaveLength(1)
    expect(u).toMatchObject({ id: e.id, model: 'other:7b', apiKey: 'key-123456' })
  })

  it('drops the saved key when the address changes or an empty key is sent', async () => {
    const store = createEngineStore(file)
    const e = await store.save({ ...base, apiKey: 'key-123456' })
    const moved = await store.save({ ...base, id: e.id, baseUrl: 'http://evil.example' })
    expect(moved.apiKey).toBeUndefined()
    const f = await store.save({ ...base, name: 'Second', apiKey: 'key-abcdef' })
    const cleared = await store.save({ ...base, name: 'Second', id: f.id, apiKey: '' })
    expect(cleared.apiKey).toBeUndefined()
    expect(store.get(f.id)?.apiKey).toBeUndefined()
  })

  it('refuses a name that is taken (any case), unknown ids and more than 10 engines', async () => {
    const store = createEngineStore(file)
    const e = await store.save(base)
    await expect(store.save({ ...base, name: 'OLLAMA AT HOME' })).rejects.toMatchObject({
      status: 409,
    })
    await expect(store.save({ ...base, id: 'aaaaaaaaaaaa' })).rejects.toBeInstanceOf(
      EngineStoreError,
    )
    // renaming to its own name in another case is fine
    await store.save({ ...base, id: e.id, name: 'ollama at home' })
    for (let i = 1; i < 10; i++) await store.save({ ...base, name: `e${i}` })
    await expect(store.save({ ...base, name: 'one too many' })).rejects.toMatchObject({
      status: 409,
    })
  })

  it('removes engines; unknown ids report false', async () => {
    const store = createEngineStore(file)
    const e = await store.save(base)
    expect(await store.remove('aaaaaaaaaaaa')).toBe(false)
    expect(await store.remove(e.id)).toBe(true)
    expect(store.list()).toEqual([])
  })

  it('parallel saves do not lose each other', async () => {
    const store = createEngineStore(file)
    await Promise.all(['a', 'b', 'c', 'd'].map((n) => store.save({ ...base, name: n })))
    expect(
      store
        .list()
        .map((e) => e.name)
        .sort(),
    ).toEqual(['a', 'b', 'c', 'd'])
  })

  it('a damaged or foreign file reads as empty and is replaced by the next save', async () => {
    const store = createEngineStore(file)
    await store.save(base)
    writeFileSync(file, '{ not json')
    expect(store.list()).toEqual([])
    writeFileSync(file, JSON.stringify({ version: 1, engines: [{ id: 'x' }] }))
    expect(store.list()).toEqual([])
    await store.save(base)
    expect(store.list()).toHaveLength(1)
  })
})
