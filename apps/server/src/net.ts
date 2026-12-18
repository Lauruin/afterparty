import type { NetworkInterfaceInfo } from 'node:os'

export type Interfaces = NodeJS.Dict<NetworkInterfaceInfo[]>

/**
 * First non-internal IPv4 address in interface order (architecture §10). Link-local addresses
 * (169.254.x.x, no DHCP lease) are skipped because phones cannot reach them.
 */
export function firstLanIPv4(interfaces: Interfaces): string | null {
  for (const list of Object.values(interfaces)) {
    for (const info of list ?? []) {
      // Node 18.0–18.3 reported `family` as a number; accept both.
      const v4 = info.family === 'IPv4' || (info.family as unknown) === 4
      if (v4 && !info.internal && !info.address.startsWith('169.254.')) return info.address
    }
  }
  return null
}

export interface JoinBase {
  /** Base URL without trailing slash; players open `<base>/play/<code>`. */
  base: string
  /** True when no LAN address was found and the base points at localhost (lobby shows a warning). */
  loopbackOnly: boolean
}

/** `PUBLIC_URL` if set, else `http://<first non-internal IPv4>:<port>`, else localhost. */
export function joinBase(opts: {
  publicUrl?: string | undefined
  port: number
  interfaces: Interfaces
}): JoinBase {
  const publicUrl = opts.publicUrl?.trim()
  if (publicUrl) return { base: publicUrl.replace(/\/+$/, ''), loopbackOnly: false }
  const ip = firstLanIPv4(opts.interfaces)
  if (ip) return { base: `http://${ip}:${opts.port}`, loopbackOnly: false }
  return { base: `http://localhost:${opts.port}`, loopbackOnly: true }
}

export function joinUrlFor(base: JoinBase, code: string): string {
  return `${base.base}/play/${code}`
}
