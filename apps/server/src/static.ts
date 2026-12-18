import { createReadStream, statSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { extname, join, resolve, sep } from 'node:path'

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
}

export function contentType(path: string): string {
  return TYPES[extname(path).toLowerCase()] ?? 'application/octet-stream'
}

function isFile(path: string): boolean {
  try {
    return statSync(path).isFile()
  } catch {
    return false
  }
}

/**
 * Resolves a URL path inside `root`. Returns null for anything that would escape it
 * (`..`, encoded separators, NUL bytes) or cannot be decoded.
 */
export function safeJoin(root: string, urlPath: string): string | null {
  let decoded: string
  try {
    decoded = decodeURIComponent(urlPath)
  } catch {
    return null
  }
  if (decoded.includes('\0') || decoded.includes('\\')) return null
  const base = resolve(root)
  const full = resolve(join(base, decoded))
  return full === base || full.startsWith(base + sep) ? full : null
}

export function sendFile(
  req: IncomingMessage,
  res: ServerResponse,
  path: string,
  cacheControl: string,
): void {
  const size = statSync(path).size
  res.writeHead(200, {
    'content-type': contentType(path),
    'content-length': size,
    'cache-control': cacheControl,
    'x-content-type-options': 'nosniff',
  })
  if (req.method === 'HEAD') {
    res.end()
    return
  }
  createReadStream(path)
    .on('error', () => res.destroy())
    .pipe(res)
}

/**
 * Serves the built web app with SPA fallback: existing files as they are, paths without a file
 * extension get `index.html`, missing assets get 404. Returns false if nothing was sent.
 */
export function serveSpa(
  req: IncomingMessage,
  res: ServerResponse,
  root: string,
  pathname: string,
): boolean {
  const index = join(root, 'index.html')
  if (!isFile(index)) return false
  const target = safeJoin(root, pathname)
  if (target && isFile(target)) {
    const immutable = target.startsWith(join(resolve(root), 'assets') + sep)
    sendFile(req, res, target, immutable ? 'public, max-age=31536000, immutable' : 'no-cache')
    return true
  }
  const last = pathname.split('/').pop() ?? ''
  if (last.includes('.')) return false
  sendFile(req, res, index, 'no-cache')
  return true
}
