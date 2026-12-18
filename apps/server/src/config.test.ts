import { mkdirSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { loadConfig, REPO_ROOT, resolvePacksDir } from './config.ts'

describe('config', () => {
  it('uses the defaults from PLAN.md T1.1', () => {
    const c = loadConfig({})
    expect(c.port).toBe(2567)
    expect(c.contentDir).toBe(join(REPO_ROOT, 'content'))
    expect(c.publicUrl).toBeUndefined()
    expect(c.studioPassword).toBeUndefined()
    expect(c.webDistDir).toBe(join(REPO_ROOT, 'apps/web/dist'))
    expect(c.modelsDir).toBe(join(REPO_ROOT, 'models'))
    expect(c.llamaServerPath).toBeUndefined()
    expect(c.ollamaUrl).toBe('http://127.0.0.1:11434')
    expect(c.spritesDir).toBe(join(REPO_ROOT, 'content/sprites'))
  })

  it('sprite packs live under the content dir unless SPRITES_DIR says otherwise', () => {
    expect(loadConfig({ CONTENT_DIR: '/data/content' }).spritesDir).toBe('/data/content/sprites')
    expect(loadConfig({ SPRITES_DIR: '/data/sprites' }).spritesDir).toBe('/data/sprites')
  })

  it('reads MODELS_DIR, LLAMA_SERVER_PATH and OLLAMA_URL (T7.10)', () => {
    const c = loadConfig({
      MODELS_DIR: '/data/models',
      LLAMA_SERVER_PATH: '/opt/llama/llama-server',
      OLLAMA_URL: 'http://gpu-box:11434/',
    })
    expect(c.modelsDir).toBe('/data/models')
    expect(c.llamaServerPath).toBe('/opt/llama/llama-server')
    expect(c.ollamaUrl).toBe('http://gpu-box:11434')
  })

  it('reads TRUST_PROXY (loopback only by default) and refuses a bad entry', () => {
    expect(loadConfig({}).trustProxy?.('172.18.0.3')).toBe(false)
    expect(loadConfig({ TRUST_PROXY: 'private' }).trustProxy?.('172.18.0.3')).toBe(true)
    expect(() => loadConfig({ TRUST_PROXY: 'caddy' })).toThrow(/TRUST_PROXY/)
  })

  it('refuses the example placeholder as STUDIO_PASSWORD', () => {
    expect(() => loadConfig({ STUDIO_PASSWORD: 'change-me' })).toThrow(/placeholder/)
    expect(() => loadConfig({ STUDIO_PASSWORD: ' Change-Me ' })).toThrow(/placeholder/)
    expect(loadConfig({ STUDIO_PASSWORD: 'change-me-not-really' }).studioPassword).toBe(
      'change-me-not-really',
    )
  })

  it('reads PORT, PUBLIC_URL and STUDIO_PASSWORD', () => {
    const c = loadConfig({ PORT: '3000', PUBLIC_URL: 'https://x.example', STUDIO_PASSWORD: 'pw' })
    expect(c.port).toBe(3000)
    expect(c.publicUrl).toBe('https://x.example')
    expect(c.studioPassword).toBe('pw')
    expect(() => loadConfig({ PORT: 'abc' })).toThrow(/PORT/)
  })

  it('CONTENT_DIR may be the content root or a directory of packs', () => {
    const root = mkdtempSync(join(tmpdir(), 'afterparty-config-'))
    expect(resolvePacksDir(root)).toBe(root)
    mkdirSync(join(root, 'packs'))
    expect(resolvePacksDir(root)).toBe(join(root, 'packs'))
    expect(loadConfig({ CONTENT_DIR: root }).packsDir).toBe(join(root, 'packs'))
  })
})
