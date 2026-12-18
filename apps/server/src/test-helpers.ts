/** Shared helpers for the server's Vitest suites (not used at runtime). */
import { mkdirSync, mkdtempSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { REPO_ROOT, type ServerConfig } from './config.ts'
import type { Logger } from './log.ts'

export const EXAMPLE_PACK_DIR = join(REPO_ROOT, 'content/examples/bike-gears/pack')

export const silentLog: Logger = { debug() {}, info() {}, warn() {}, error() {} }

/** A temporary CONTENT_DIR with `packs/bike-gears` → the example pack. */
export function tempContentDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'afterparty-test-'))
  mkdirSync(join(dir, 'packs'))
  symlinkSync(EXAMPLE_PACK_DIR, join(dir, 'packs', 'bike-gears'), 'dir')
  return dir
}

export function testConfig(overrides: Partial<ServerConfig> = {}): ServerConfig {
  const contentDir = overrides.contentDir ?? tempContentDir()
  return {
    port: 0,
    host: '127.0.0.1',
    publicUrl: undefined,
    contentDir,
    packsDir: join(contentDir, 'packs'),
    spritesDir: join(contentDir, 'sprites'),
    studioPassword: undefined,
    webDistDir: join(contentDir, 'no-web-dist'),
    version: 'test',
    logLevel: 'silent',
    modelsDir: join(contentDir, 'models'),
    llamaServerPath: undefined,
    ollamaUrl: 'http://127.0.0.1:9',
    ...overrides,
  }
}

export async function waitFor(
  cond: () => boolean,
  timeoutMs = 3000,
  what = 'condition',
): Promise<void> {
  const start = Date.now()
  while (!cond()) {
    if (Date.now() - start > timeoutMs) throw new Error(`timed out waiting for ${what}`)
    await new Promise((r) => setTimeout(r, 10))
  }
}

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
