import { createHash, timingSafeEqual } from 'node:crypto'
import type { IncomingHttpHeaders } from 'node:http'

export type StudioAuthResult =
  | { ok: true }
  /** 401 asks for Basic auth (a password is configured); 403 when no password is set. */
  | { ok: false; status: 401 | 403 }

/** Host names a browser uses for this computer (DNS rebinding sends the attacker's name). */
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])

/** The `Host` header names this computer (any port); a missing header (no browser) counts. */
export function isLocalHost(host: string | undefined): boolean {
  if (host === undefined) return true
  const name = host.trim().toLowerCase().replace(/:\d+$/, '')
  return LOCAL_HOSTS.has(name)
}

/**
 * Cross-site request check for state-changing Studio requests (CSRF): browsers send
 * `Sec-Fetch-Site` and, on POST, `Origin`. A request from another site (or a sandboxed page with
 * `Origin: null`) is refused; tools such as curl send neither and are judged by the auth alone.
 */
export function isCrossSite(headers: IncomingHttpHeaders): boolean {
  const site = headers['sec-fetch-site']
  if (site !== undefined && site !== 'same-origin' && site !== 'none') return true
  const origin = headers.origin
  if (origin === undefined) return false
  try {
    return new URL(origin).host !== (headers.host ?? '').toLowerCase()
  } catch {
    return true
  }
}

const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1'])

export function isLoopback(remoteAddress: string | undefined): boolean {
  return remoteAddress !== undefined && LOOPBACK.has(remoteAddress)
}

function safeEqual(a: string, b: string): boolean {
  const ha = createHash('sha256').update(a).digest()
  const hb = createHash('sha256').update(b).digest()
  return timingSafeEqual(ha, hb)
}

/** Password from an `Authorization: Basic base64(user:password)` header (user is ignored). */
export function basicAuthPassword(header: string | undefined): string | null {
  if (!header) return null
  const m = /^Basic\s+([A-Za-z0-9+/=]+)\s*$/i.exec(header)
  if (!m?.[1]) return null
  const decoded = Buffer.from(m[1], 'base64').toString('utf8')
  const colon = decoded.indexOf(':')
  return colon === -1 ? null : decoded.slice(colon + 1)
}

/**
 * Studio gating (architecture §9): allowed from 127.0.0.1/::1, or with HTTP Basic auth matching
 * `STUDIO_PASSWORD`. Requests carrying proxy headers (`X-Forwarded-For`, `Forwarded`) never
 * count as local, so a reverse proxy on the same machine does not open the Studio to everyone.
 * Loopback trust also needs a local `Host` header, so a DNS-rebinding page (attacker domain
 * resolving to 127.0.0.1) does not get it (D87).
 */
export function checkStudioAuth(
  req: { remoteAddress: string | undefined; headers: IncomingHttpHeaders },
  password: string | undefined,
): StudioAuthResult {
  const proxied =
    req.headers['x-forwarded-for'] !== undefined || req.headers.forwarded !== undefined
  if (!proxied && isLoopback(req.remoteAddress) && isLocalHost(req.headers.host)) {
    return { ok: true }
  }
  if (!password) return { ok: false, status: 403 }
  const given = basicAuthPassword(req.headers.authorization)
  if (given !== null && safeEqual(given, password)) return { ok: true }
  return { ok: false, status: 401 }
}
