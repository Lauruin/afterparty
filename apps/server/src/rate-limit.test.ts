import { describe, expect, it } from 'vitest'
import { addressKey, clientAddress, createRateLimiter, parseTrustProxy } from './rate-limit.ts'

describe('createRateLimiter', () => {
  it('allows a burst per key, then refills over time', () => {
    let t = 1000
    const limiter = createRateLimiter({ capacity: 2, perSecond: 1 }, () => t)
    expect(limiter.allow('a')).toBe(true)
    expect(limiter.allow('a')).toBe(true)
    expect(limiter.allow('a')).toBe(false)
    expect(limiter.allow('b')).toBe(true)
    t += 1000
    expect(limiter.allow('a')).toBe(true)
    expect(limiter.allow('a')).toBe(false)
  })

  it('stays bounded: drops a key only when it must', () => {
    const limiter = createRateLimiter({ capacity: 1, perSecond: 0 }, () => 0, 2)
    expect(limiter.allow('a')).toBe(true)
    expect(limiter.allow('b')).toBe(true)
    expect(limiter.allow('c')).toBe(true) // drops "a" (all equal: the first found)
    expect(limiter.allow('a')).toBe(true)
    expect(limiter.allow('c')).toBe(false)
  })

  it('forgets refilled buckets before one still in use (a flood of new keys cannot reset it)', () => {
    let t = 0
    const limiter = createRateLimiter({ capacity: 3, perSecond: 1 }, () => t, 3)
    expect([1, 2, 3].map(() => limiter.allow('victim'))).toEqual([true, true, true])
    limiter.allow('x1')
    limiter.allow('x2')
    t = 1500 // x1 and x2 refilled; victim has 1.5 tokens, every flood key keeps 2
    for (let i = 0; i < 10; i++) limiter.allow(`flood${i}`)
    expect(limiter.allow('victim')).toBe(true)
    expect(limiter.allow('victim')).toBe(false)
  })

  it('refunds a token', () => {
    const limiter = createRateLimiter({ capacity: 1, perSecond: 0 }, () => 0)
    expect(limiter.allow('a')).toBe(true)
    limiter.refund('a')
    limiter.refund('unknown')
    expect(limiter.allow('a')).toBe(true)
    expect(limiter.allow('a')).toBe(false)
  })
})

describe('clientAddress', () => {
  const req = (remoteAddress: string, xff?: string) => ({
    socket: { remoteAddress },
    headers: xff === undefined ? {} : { 'x-forwarded-for': xff },
  })
  it('uses the peer address', () => {
    expect(clientAddress(req('192.168.1.20'))).toBe('192.168.1.20')
  })
  it('trusts X-Forwarded-For only from a local proxy, and only its last entry', () => {
    expect(clientAddress(req('127.0.0.1', '6.6.6.6, 203.0.113.5'))).toBe('203.0.113.5')
    expect(clientAddress(req('192.168.1.20', '203.0.113.5'))).toBe('192.168.1.20')
    expect(clientAddress(req('::1', ' '))).toBe('::1')
  })
  it('trusts a proxy in the compose network when TRUST_PROXY names it', () => {
    const trust = parseTrustProxy('private')
    expect(clientAddress(req('172.18.0.3', '203.0.113.5'), trust)).toBe('203.0.113.5')
    expect(clientAddress(req('::ffff:172.18.0.3', '203.0.113.5'), trust)).toBe('203.0.113.5')
    expect(clientAddress(req('127.0.0.1', '203.0.113.9'), trust)).toBe('203.0.113.9')
    expect(clientAddress(req('198.51.100.7', '203.0.113.5'), trust)).toBe('198.51.100.7')
    const one = parseTrustProxy(' 172.18.0.3, 2001:db8::/32 ')
    expect(clientAddress(req('172.18.0.3', '203.0.113.5'), one)).toBe('203.0.113.5')
    expect(clientAddress(req('172.18.0.4', '203.0.113.5'), one)).toBe('172.18.0.4')
    expect(clientAddress(req('2001:db8::1', '203.0.113.5'), one)).toBe('203.0.113.5')
  })
  it('rejects bad TRUST_PROXY entries and trusts only loopback when unset', () => {
    expect(() => parseTrustProxy('nope')).toThrow(/TRUST_PROXY/)
    expect(() => parseTrustProxy('10.0.0.0/33')).toThrow(/TRUST_PROXY/)
    expect(() => parseTrustProxy('10.0.0.0/8/1')).toThrow(/TRUST_PROXY/)
    const none = parseTrustProxy(undefined)
    expect(none('::1')).toBe(true)
    expect(none('10.0.0.1')).toBe(false)
  })
  it('keys IPv6 clients by their /64 and unwraps IPv4-mapped addresses', () => {
    expect(addressKey('2001:db8:1:2:aaaa::1')).toBe('2001:db8:1:2::/64')
    expect(addressKey('2001:DB8:1:2:ffff:1:2:3')).toBe('2001:db8:1:2::/64')
    expect(addressKey('2001:db8::5')).toBe('2001:db8:0:0::/64')
    expect(addressKey('::1')).toBe('::1')
    expect(addressKey('::')).toBe('0:0:0:0::/64')
    expect(addressKey('::ffff:192.168.1.20')).toBe('192.168.1.20')
    expect(addressKey('192.168.1.20')).toBe('192.168.1.20')
    expect(addressKey('')).toBe('')
    expect(clientAddress(req('127.0.0.1', '2001:db8:1:2::77'))).toBe('2001:db8:1:2::/64')
  })
})
