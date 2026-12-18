import type { IncomingMessage, ServerResponse } from 'node:http'
import { checkStudioAuth, isCrossSite } from './studio-auth.ts'

/** Largest JSON body the API accepts (architecture §12). */
export const MAX_BODY_BYTES = 64 * 1024

/** A failure with an HTTP status; the message goes to the client as `{error}`. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
  }
}

export type Handler = (
  req: IncomingMessage,
  res: ServerResponse,
  params: string[],
) => Promise<void> | void

export type Route = { method: string; pattern: RegExp; handler: Handler }

export function sendJson(
  res: ServerResponse,
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
) {
  const json = JSON.stringify(body)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(json),
    'cache-control': 'no-store',
    ...headers,
  })
  res.end(json)
}

export function readJsonBody(req: IncomingMessage, maxBytes = MAX_BODY_BYTES): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const type = req.headers['content-type'] ?? ''
    if (!type.toLowerCase().startsWith('application/json')) {
      reject(new HttpError(415, 'expected application/json'))
      return
    }
    const chunks: Buffer[] = []
    let size = 0
    let tooLarge = false
    req.on('data', (chunk: Buffer) => {
      if (tooLarge) return
      size += chunk.length
      if (size > maxBytes) {
        // Answer right away; the connection is closed after the response (see the handler).
        tooLarge = true
        chunks.length = 0
        reject(new HttpError(413, 'body too large'))
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      if (tooLarge) return
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || 'null'))
      } catch {
        reject(new HttpError(400, 'invalid JSON'))
      }
    })
    req.on('error', reject)
  })
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

/**
 * Throws 401/403 unless the request may use the Studio (architecture §9). State-changing
 * requests from another site are refused first (CSRF, D87): loopback trust and cached Basic
 * credentials would otherwise let any page the presenter visits call the Studio.
 */
export function requireStudio(req: IncomingMessage, studioPassword: string | undefined) {
  if (!SAFE_METHODS.has(req.method ?? 'GET') && isCrossSite(req.headers)) {
    throw new HttpError(403, 'cross-site requests to the Studio are not allowed')
  }
  const auth = checkStudioAuth(
    { remoteAddress: req.socket.remoteAddress, headers: req.headers },
    studioPassword,
  )
  if (auth.ok) return
  if (auth.status === 401) throw new HttpError(401, 'studio password required')
  throw new HttpError(403, 'studio is only available on this computer (set STUDIO_PASSWORD)')
}
