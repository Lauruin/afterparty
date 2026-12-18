import type { IncomingHttpHeaders } from 'node:http'
import { BlockList, isIP } from 'node:net'
import { TokenBucket } from '@afterparty/engine'
import { isLoopback } from './studio-auth.ts'

export type RateLimit = { capacity: number; perSecond: number }

/**
 * Token bucket per key (the client address, a username, ...) for HTTP routes. The map is bounded:
 * when it is full, buckets that have refilled are forgotten (that changes nothing); if none has,
 * the one with the most tokens left goes, so a flood of new keys cannot reset a drained bucket.
 */
export function createRateLimiter(limit: RateLimit, now: () => number = Date.now, maxKeys = 1000) {
  const buckets = new Map<string, TokenBucket>()
  const makeRoom = () => {
    const t = now()
    let fullest: string | undefined
    let most = -1
    for (const [key, bucket] of buckets) {
      const left = bucket.available(t)
      if (left >= limit.capacity) buckets.delete(key)
      else if (left > most) [fullest, most] = [key, left]
    }
    if (buckets.size >= maxKeys && fullest !== undefined) buckets.delete(fullest)
  }
  return {
    allow(key: string): boolean {
      let bucket = buckets.get(key)
      if (!bucket) {
        if (buckets.size >= maxKeys) makeRoom()
        bucket = new TokenBucket(limit.capacity, limit.perSecond)
        buckets.set(key, bucket)
      }
      return bucket.allow(now())
    },
    /** Gives back the token of a request that turned out fine (e.g. a correct password). */
    refund(key: string): void {
      buckets.get(key)?.refund()
    },
  }
}

export type RateLimiter = ReturnType<typeof createRateLimiter>

/** Which TCP peers are reverse proxies whose `X-Forwarded-For` is believed. */
export type ProxyTrust = (peer: string) => boolean

/** Private and unique-local ranges: what `TRUST_PROXY=private` adds (a Docker network). */
const PRIVATE_RANGES: [string, number, 'ipv4' | 'ipv6'][] = [
  ['10.0.0.0', 8, 'ipv4'],
  ['172.16.0.0', 12, 'ipv4'],
  ['192.168.0.0', 16, 'ipv4'],
  ['fc00::', 7, 'ipv6'],
]

/**
 * Parses `TRUST_PROXY`: a comma list of IP addresses, CIDR ranges (`172.18.0.0/16`) or the word
 * `private` (all private ranges). Loopback is always trusted (Caddy on the same machine). Set it
 * only when the app port is reachable from the proxy alone (docker-compose: `expose`, no `ports`),
 * since a trusted peer chooses the address its requests are limited by. Throws on a bad entry.
 */
export function parseTrustProxy(value: string | undefined): ProxyTrust {
  const list = new BlockList()
  for (const raw of (value ?? '').split(',')) {
    const entry = raw.trim()
    if (!entry) continue
    if (entry.toLowerCase() === 'private') {
      for (const [net, prefix, type] of PRIVATE_RANGES) list.addSubnet(net, prefix, type)
      continue
    }
    const [ip = '', prefix, ...rest] = entry.split('/')
    const version = isIP(ip)
    const bits = prefix === undefined ? undefined : Number(prefix)
    const max = version === 4 ? 32 : 128
    if (
      version === 0 ||
      rest.length > 0 ||
      (bits !== undefined && (!Number.isInteger(bits) || bits < 0 || bits > max))
    ) {
      throw new Error(`invalid TRUST_PROXY entry: ${entry}`)
    }
    const type = version === 4 ? 'ipv4' : 'ipv6'
    if (bits === undefined) list.addAddress(ip, type)
    else list.addSubnet(ip, bits, type)
  }
  return (peer) => {
    if (isLoopback(peer)) return true
    const version = isIP(peer)
    return version !== 0 && list.check(peer, version === 4 ? 'ipv4' : 'ipv6')
  }
}

/** The 8 groups of an IPv6 address (`::` expanded), or null for anything else. */
function ipv6Groups(address: string): string[] | null {
  if (isIP(address) !== 6 || address.includes('.')) return null
  const [head = '', tail] = address.split('::')
  const left = head ? head.split(':') : []
  const right = tail ? tail.split(':') : []
  const fill = tail === undefined ? [] : Array(8 - left.length - right.length).fill('0')
  return [...left, ...fill, ...right].map((g) => g.toLowerCase().replace(/^0+(?=.)/, ''))
}

/**
 * The rate-limit key of an address: IPv4 as is (also when IPv4-mapped), IPv6 by its /64, the
 * block one customer usually gets, so rotating addresses inside it does not reset the limit.
 */
export function addressKey(address: string): string {
  if (isLoopback(address)) return address
  const v4 = address.startsWith('::ffff:') ? address.slice(7) : address
  if (isIP(v4) === 4) return v4
  const groups = ipv6Groups(address)
  return groups ? `${groups.slice(0, 4).join(':')}::/64` : address
}

/**
 * The client address for rate limits. Behind a trusted reverse proxy (Caddy on this machine, or
 * in the compose network with TRUST_PROXY) the last `X-Forwarded-For` entry, the address the
 * proxy saw, is used; any other peer cannot pick its key with that header.
 */
export function clientAddress(
  req: { socket: { remoteAddress?: string | undefined }; headers: IncomingHttpHeaders },
  trustProxy: ProxyTrust = isLoopback,
): string {
  const peer = req.socket.remoteAddress ?? ''
  const forwarded = req.headers['x-forwarded-for']
  const last = typeof forwarded === 'string' ? forwarded.split(',').at(-1)?.trim() : undefined
  return addressKey(last && trustProxy(peer) ? last : peer)
}
