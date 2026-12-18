import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { type LogLevel, parseLogLevel } from './log.ts'
import { type ProxyTrust, parseTrustProxy } from './rate-limit.ts'

const here = dirname(fileURLToPath(import.meta.url))
export const SERVER_DIR = resolve(here, '..')
export const REPO_ROOT = resolve(SERVER_DIR, '../..')

export interface ServerConfig {
  port: number
  /** Bind address (all interfaces so phones on the LAN can connect). */
  host: string
  publicUrl: string | undefined
  contentDir: string
  /** Directory holding one sub-directory per pack. */
  packsDir: string
  /** Directory holding one `<id>.json` per sprite pack (pixel-art editor). */
  spritesDir: string
  studioPassword: string | undefined
  /** Built web app; served with SPA fallback when it exists. */
  webDistDir: string
  version: string
  logLevel: LogLevel
  /** Local model manager (T7.10): GGUF files, llama-server builds and settings. */
  modelsDir: string
  /** A llama-server the user installed (wins over a downloaded one and PATH). */
  llamaServerPath: string | undefined
  /** Ollama root URL for the "installed vision models" list. */
  ollamaUrl: string
  /** Peers whose `X-Forwarded-For` is believed for rate limits (`TRUST_PROXY`; loopback only). */
  trustProxy?: ProxyTrust
}

/**
 * `CONTENT_DIR/packs` when it exists, else `CONTENT_DIR` itself, so CONTENT_DIR can point at
 * either the content root or straight at a directory of packs.
 */
export function resolvePacksDir(contentDir: string): string {
  const packs = join(contentDir, 'packs')
  return existsSync(packs) ? packs : contentDir
}

function readVersion(): string {
  try {
    const pkg: unknown = JSON.parse(readFileSync(join(SERVER_DIR, 'package.json'), 'utf8'))
    if (
      typeof pkg === 'object' &&
      pkg !== null &&
      'version' in pkg &&
      typeof pkg.version === 'string'
    ) {
      return pkg.version
    }
  } catch {
    // fall through
  }
  return '0.0.0'
}

/** Placeholder values from examples and docs: a published password protects nothing. */
const PLACEHOLDER_PASSWORDS = new Set(['change-me', 'changeme', 'password', '...'])

function studioPasswordFrom(env: NodeJS.ProcessEnv): string | undefined {
  const pw = env.STUDIO_PASSWORD || undefined
  if (pw !== undefined && PLACEHOLDER_PASSWORDS.has(pw.trim().toLowerCase())) {
    throw new Error('STUDIO_PASSWORD is still the example placeholder: pick your own password')
  }
  return pw
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const port = Number(env.PORT ?? 2567)
  if (!Number.isInteger(port) || port < 0 || port > 65535)
    throw new Error(`invalid PORT: ${env.PORT}`)
  const contentDir = resolve(env.CONTENT_DIR || join(REPO_ROOT, 'content'))
  return {
    port,
    host: '0.0.0.0',
    publicUrl: env.PUBLIC_URL || undefined,
    contentDir,
    packsDir: resolvePacksDir(contentDir),
    spritesDir: resolve(env.SPRITES_DIR || join(contentDir, 'sprites')),
    studioPassword: studioPasswordFrom(env),
    webDistDir: resolve(env.WEB_DIST_DIR || join(REPO_ROOT, 'apps/web/dist')),
    version: readVersion(),
    logLevel: parseLogLevel(env.LOG_LEVEL),
    modelsDir: resolve(env.MODELS_DIR || join(REPO_ROOT, 'models')),
    llamaServerPath: env.LLAMA_SERVER_PATH ? resolve(env.LLAMA_SERVER_PATH) : undefined,
    ollamaUrl: (env.OLLAMA_URL || 'http://127.0.0.1:11434').replace(/\/+$/, ''),
    trustProxy: parseTrustProxy(env.TRUST_PROXY),
  }
}
