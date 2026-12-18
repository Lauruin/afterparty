/** Test helpers for the local model manager (not used at runtime). */
import { chmodSync, writeFileSync } from 'node:fs'
import { createServer, type IncomingMessage, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'

export type Served =
  | { kind: 'json'; body: unknown; status?: number }
  | {
      kind: 'file'
      body: Buffer
      /** Answer 200 with the whole file even when a Range is asked for. */
      ignoreRange?: boolean
      /** Send this many bytes, then stall (until the client aborts). */
      stallAfter?: number
      status?: number
    }

export type FileServer = {
  base: string
  requests: { path: string; range: string | undefined; ua: string | undefined }[]
  routes: Map<string, Served>
  close(): Promise<void>
}

/** A local HTTP server for downloads: JSON answers and files with Range support. */
export async function startFileServer(routes: Record<string, Served>): Promise<FileServer> {
  const map = new Map(Object.entries(routes))
  const requests: FileServer['requests'] = []
  const server: Server = createServer((req: IncomingMessage, res) => {
    const path = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname)
    requests.push({ path, range: req.headers.range, ua: req.headers['user-agent'] })
    const r = map.get(path)
    if (!r) {
      res.writeHead(404).end('not found')
      return
    }
    if (r.kind === 'json') {
      res.writeHead(r.status ?? 200, { 'content-type': 'application/json' })
      res.end(JSON.stringify(r.body))
      return
    }
    if (r.status && r.status !== 200) {
      res.writeHead(r.status).end()
      return
    }
    let start = 0
    const m = /^bytes=(\d+)-$/.exec(req.headers.range ?? '')
    if (m && !r.ignoreRange) {
      start = Number(m[1])
      if (start >= r.body.length) {
        res.writeHead(416).end()
        return
      }
      res.writeHead(206, {
        'content-range': `bytes ${start}-${r.body.length - 1}/${r.body.length}`,
        'content-length': r.body.length - start,
      })
    } else {
      res.writeHead(200, { 'content-length': r.body.length })
    }
    const rest = r.body.subarray(start)
    if (r.stallAfter !== undefined) {
      res.write(rest.subarray(0, r.stallAfter))
      req.on('close', () => res.destroy())
      return
    }
    res.end(rest)
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo
  return {
    base: `http://127.0.0.1:${port}`,
    requests,
    routes: map,
    close: () =>
      new Promise((resolve) => {
        server.closeAllConnections()
        server.close(() => resolve())
      }),
  }
}

/** A minimal ustar archive (files, dirs and symlinks) for the extractor tests. */
export function makeTar(
  entries: (
    | { path: string; data: string | Buffer; mode?: number }
    | { path: string; dir: true }
    | { path: string; link: string }
    /** A pax extended header (type x) whose `path` applies to the next entry. */
    | { paxPath: string }
  )[],
): Buffer {
  const blocks: Buffer[] = []
  for (const e of entries) {
    const h = Buffer.alloc(512)
    let data = 'data' in e ? Buffer.from(e.data) : Buffer.alloc(0)
    if ('paxPath' in e) {
      const body = ` path=${e.paxPath}\n`
      let len = body.length + 2
      if (String(len).length + body.length !== len) len = String(len + 1).length + body.length
      data = Buffer.from(`${len}${body}`)
    }
    h.write('paxPath' in e ? 'PaxHeader' : e.path, 0, 100, 'utf8')
    h.write(`${((('mode' in e && e.mode) || 0o644) as number).toString(8).padStart(7, '0')}\0`, 100)
    h.write('0000000\0', 108)
    h.write('0000000\0', 116)
    h.write(`${data.length.toString(8).padStart(11, '0')}\0`, 124)
    h.write('00000000000\0', 136)
    h.write('        ', 148)
    h.write('dir' in e ? '5' : 'link' in e ? '2' : 'paxPath' in e ? 'x' : '0', 156)
    if ('link' in e) h.write(e.link, 157, 100, 'utf8')
    h.write('ustar\0', 257)
    h.write('00', 263)
    let sum = 0
    for (const b of h) sum += b
    h.write(`${sum.toString(8).padStart(6, '0')}\0 `, 148)
    blocks.push(h, data, Buffer.alloc((512 - (data.length % 512)) % 512))
  }
  blocks.push(Buffer.alloc(1024))
  return Buffer.concat(blocks)
}

/**
 * A stand-in for llama-server (a Node script with a shebang): serves `/health` (503 once, then
 * 200) on `--port`, prints its arguments, exits on SIGTERM. A model file containing `crash`
 * makes it exit at once; `hang` makes it never become healthy.
 */
export const FAKE_LLAMA_SERVER = `#!/usr/bin/env node
const http = require('node:http')
const fs = require('node:fs')
const args = process.argv.slice(2)
const arg = (k) => args[args.indexOf(k) + 1]
const model = fs.readFileSync(arg('--model'), 'utf8')
console.error('fake llama-server ' + JSON.stringify(args))
if (model.includes('crash')) { console.error('error: failed to load model'); process.exit(1) }
let calls = 0
http.createServer((req, res) => {
  if (req.url === '/health') {
    calls++
    const ready = calls > 1 && !model.includes('hang')
    res.writeHead(ready ? 200 : 503, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ status: ready ? 'ok' : 'loading' }))
    return
  }
  res.writeHead(404).end()
}).listen(Number(arg('--port')), arg('--host'), () => console.log('server is listening'))
process.on('SIGTERM', () => process.exit(0))
`

export function writeFakeLlamaServer(dir: string, name = 'llama-server'): string {
  const path = join(dir, name)
  writeFileSync(path, FAKE_LLAMA_SERVER)
  chmodSync(path, 0o755)
  return path
}
