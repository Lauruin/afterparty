import { describe, expect, it } from 'vitest'
import {
  basicAuthPassword,
  checkStudioAuth,
  isCrossSite,
  isLocalHost,
  isLoopback,
} from './studio-auth.ts'

const basic = (user: string, pw: string) =>
  `Basic ${Buffer.from(`${user}:${pw}`).toString('base64')}`

describe('isLoopback', () => {
  it('recognises IPv4, IPv6 and IPv4-mapped loopback', () => {
    expect(isLoopback('127.0.0.1')).toBe(true)
    expect(isLoopback('::1')).toBe(true)
    expect(isLoopback('::ffff:127.0.0.1')).toBe(true)
    expect(isLoopback('192.168.0.5')).toBe(false)
    expect(isLoopback(undefined)).toBe(false)
  })
})

describe('basicAuthPassword', () => {
  it('extracts the password and ignores the user name', () => {
    expect(basicAuthPassword(basic('anyone', 'p:a:ss'))).toBe('p:a:ss')
    expect(basicAuthPassword(basic('', 'pw'))).toBe('pw')
  })

  it('returns null for missing or malformed headers', () => {
    expect(basicAuthPassword(undefined)).toBeNull()
    expect(basicAuthPassword('Bearer abc')).toBeNull()
    expect(basicAuthPassword(`Basic ${Buffer.from('nocolon').toString('base64')}`)).toBeNull()
  })
})

describe('checkStudioAuth', () => {
  const local = { remoteAddress: '127.0.0.1', headers: {} }
  const remote = { remoteAddress: '192.168.0.20', headers: {} }

  it('allows localhost without a password', () => {
    expect(checkStudioAuth(local, undefined)).toEqual({ ok: true })
    expect(checkStudioAuth({ remoteAddress: '::1', headers: {} }, 'pw')).toEqual({ ok: true })
  })

  it('forbids other hosts when no password is set', () => {
    expect(checkStudioAuth(remote, undefined)).toEqual({ ok: false, status: 403 })
    expect(
      checkStudioAuth(
        { remoteAddress: '192.168.0.20', headers: { authorization: basic('u', 'x') } },
        undefined,
      ),
    ).toEqual({ ok: false, status: 403 })
  })

  it('requires the right Basic password from other hosts', () => {
    expect(checkStudioAuth(remote, 'secret')).toEqual({ ok: false, status: 401 })
    expect(
      checkStudioAuth({ ...remote, headers: { authorization: basic('u', 'wrong') } }, 'secret'),
    ).toEqual({ ok: false, status: 401 })
    expect(
      checkStudioAuth({ ...remote, headers: { authorization: basic('u', 'secret') } }, 'secret'),
    ).toEqual({ ok: true })
  })

  it('does not treat proxied requests from localhost as local', () => {
    const proxied = { remoteAddress: '127.0.0.1', headers: { 'x-forwarded-for': '203.0.113.9' } }
    expect(checkStudioAuth(proxied, undefined)).toEqual({ ok: false, status: 403 })
    expect(
      checkStudioAuth({ remoteAddress: '::1', headers: { forwarded: 'for=1.2.3.4' } }, 'pw'),
    ).toEqual({
      ok: false,
      status: 401,
    })
    expect(
      checkStudioAuth(
        { ...proxied, headers: { ...proxied.headers, authorization: basic('u', 'pw') } },
        'pw',
      ),
    ).toEqual({ ok: true })
  })
})

describe('isLocalHost (DNS rebinding)', () => {
  it('accepts the local names with any port and a missing header', () => {
    expect(isLocalHost('localhost:2567')).toBe(true)
    expect(isLocalHost('127.0.0.1')).toBe(true)
    expect(isLocalHost('[::1]:5173')).toBe(true)
    expect(isLocalHost('LOCALHOST')).toBe(true)
    expect(isLocalHost(undefined)).toBe(true)
  })

  it('rejects other names, also ones that start like a local one', () => {
    expect(isLocalHost('evil.example:2567')).toBe(false)
    expect(isLocalHost('localhost.evil.example')).toBe(false)
    expect(isLocalHost('127.0.0.1.nip.io')).toBe(false)
    expect(isLocalHost('192.168.1.20:2567')).toBe(false)
  })

  it('denies loopback trust to a rebinding page but keeps the password route', () => {
    const rebound = { remoteAddress: '127.0.0.1', headers: { host: 'evil.example:2567' } }
    expect(checkStudioAuth(rebound, undefined)).toEqual({ ok: false, status: 403 })
    expect(checkStudioAuth(rebound, 'pw')).toEqual({ ok: false, status: 401 })
    expect(
      checkStudioAuth(
        { ...rebound, headers: { ...rebound.headers, authorization: basic('u', 'pw') } },
        'pw',
      ),
    ).toEqual({ ok: true })
    expect(
      checkStudioAuth({ remoteAddress: '::1', headers: { host: 'localhost:2567' } }, undefined),
    ).toEqual({ ok: true })
  })
})

describe('isCrossSite (CSRF)', () => {
  it('lets same-origin browser requests and non-browser tools through', () => {
    expect(isCrossSite({})).toBe(false)
    expect(isCrossSite({ host: 'localhost:2567', 'sec-fetch-site': 'same-origin' })).toBe(false)
    expect(isCrossSite({ host: 'localhost:2567', origin: 'http://localhost:2567' })).toBe(false)
    expect(isCrossSite({ host: 'party.example', origin: 'https://party.example' })).toBe(false)
    expect(isCrossSite({ 'sec-fetch-site': 'none' })).toBe(false)
  })

  it('refuses other sites, sibling subdomains and opaque origins', () => {
    expect(isCrossSite({ host: '127.0.0.1:2567', 'sec-fetch-site': 'cross-site' })).toBe(true)
    expect(isCrossSite({ host: '127.0.0.1:2567', 'sec-fetch-site': 'same-site' })).toBe(true)
    expect(isCrossSite({ host: '127.0.0.1:2567', origin: 'https://evil.example' })).toBe(true)
    expect(isCrossSite({ host: '127.0.0.1:2567', origin: 'http://127.0.0.1:9999' })).toBe(true)
    expect(isCrossSite({ host: '127.0.0.1:2567', origin: 'null' })).toBe(true)
  })
})
