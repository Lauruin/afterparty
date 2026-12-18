import type { NetworkInterfaceInfo } from 'node:os'
import { describe, expect, it } from 'vitest'
import { firstLanIPv4, joinBase, joinUrlFor } from './net.ts'

function v4(address: string, internal = false): NetworkInterfaceInfo {
  return {
    address,
    family: 'IPv4',
    internal,
    netmask: '255.255.255.0',
    mac: '00:00:00:00:00:00',
    cidr: null,
  }
}
function v6(address: string, internal = false): NetworkInterfaceInfo {
  return {
    address,
    family: 'IPv6',
    internal,
    netmask: 'ffff::',
    mac: '00:00:00:00:00:00',
    cidr: null,
    scopeid: 0,
  }
}

describe('firstLanIPv4', () => {
  it('skips loopback, IPv6 and link-local addresses', () => {
    expect(
      firstLanIPv4({
        lo: [v4('127.0.0.1', true), v6('::1', true)],
        eth0: [v6('fe80::1'), v4('169.254.10.2')],
        wlan0: [v4('192.168.0.42')],
        eth1: [v4('10.0.0.5')],
      }),
    ).toBe('192.168.0.42')
  })

  it('returns null when only loopback exists', () => {
    expect(firstLanIPv4({ lo: [v4('127.0.0.1', true)] })).toBeNull()
    expect(firstLanIPv4({})).toBeNull()
  })

  it('accepts the numeric family of old Node versions', () => {
    const info = { ...v4('192.168.1.9'), family: 4 } as unknown as NetworkInterfaceInfo
    expect(firstLanIPv4({ en0: [info] })).toBe('192.168.1.9')
  })
})

describe('joinBase', () => {
  const interfaces = { lo: [v4('127.0.0.1', true)], en0: [v4('192.168.0.42')] }

  it('prefers PUBLIC_URL and strips trailing slashes', () => {
    expect(joinBase({ publicUrl: 'https://quiz.example.org/', port: 2567, interfaces })).toEqual({
      base: 'https://quiz.example.org',
      loopbackOnly: false,
    })
  })

  it('falls back to the first LAN IPv4 with the port', () => {
    expect(joinBase({ publicUrl: '  ', port: 2567, interfaces })).toEqual({
      base: 'http://192.168.0.42:2567',
      loopbackOnly: false,
    })
  })

  it('uses localhost and flags loopbackOnly without a LAN address', () => {
    expect(joinBase({ port: 8080, interfaces: { lo: [v4('127.0.0.1', true)] } })).toEqual({
      base: 'http://localhost:8080',
      loopbackOnly: true,
    })
  })

  it('builds the /play/<code> URL', () => {
    expect(joinUrlFor({ base: 'http://10.0.0.2:2567', loopbackOnly: false }, 'BCDF')).toBe(
      'http://10.0.0.2:2567/play/BCDF',
    )
  })
})
