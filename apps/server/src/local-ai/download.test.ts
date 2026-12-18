import { createHash, randomBytes } from 'node:crypto'
import { existsSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { DownloadError, downloadFile, partPath } from './download.ts'
import { type FileServer, startFileServer } from './test-fixtures.ts'

const DATA = randomBytes(200_000)
const SHA = createHash('sha256').update(DATA).digest('hex')

let srv: FileServer
beforeAll(async () => {
  srv = await startFileServer({
    '/model.gguf': { kind: 'file', body: DATA },
    '/no-range.gguf': { kind: 'file', body: DATA, ignoreRange: true },
    '/stall.gguf': { kind: 'file', body: DATA, stallAfter: 50_000 },
  })
})
afterAll(() => srv.close())

const dir = () => mkdtempSync(join(tmpdir(), 'ap-dl-'))
const spec = (dest: string, path = '/model.gguf', sha = SHA) => ({
  url: `${srv.base}${path}`,
  dest,
  size: DATA.length,
  sha256: sha,
})

describe('downloadFile', () => {
  it('downloads, verifies and renames the part; reports progress', async () => {
    const dest = join(dir(), 'm.gguf')
    const seen: number[] = []
    await downloadFile(spec(dest), { onProgress: (n) => seen.push(n) })
    expect(readFileSync(dest).equals(DATA)).toBe(true)
    expect(existsSync(partPath(dest))).toBe(false)
    expect(seen[0]).toBe(0)
    expect(seen.at(-1)).toBe(DATA.length)
  })

  it('resumes a part with a Range request', async () => {
    const dest = join(dir(), 'm.gguf')
    writeFileSync(partPath(dest), DATA.subarray(0, 70_000))
    const before = srv.requests.length
    const seen: number[] = []
    await downloadFile(spec(dest), { onProgress: (n) => seen.push(n) })
    expect(srv.requests.slice(before).map((r) => r.range)).toEqual(['bytes=70000-'])
    expect(seen[0]).toBe(70_000)
    expect(readFileSync(dest).equals(DATA)).toBe(true)
  })

  it('starts over when the server ignores the Range header', async () => {
    const dest = join(dir(), 'm.gguf')
    writeFileSync(partPath(dest), Buffer.alloc(70_000, 7)) // wrong bytes: must be replaced
    await downloadFile(spec(dest, '/no-range.gguf'))
    expect(readFileSync(dest).equals(DATA)).toBe(true)
  })

  it('deletes the part on a checksum mismatch', async () => {
    const dest = join(dir(), 'm.gguf')
    const err = await downloadFile(spec(dest, '/model.gguf', 'f'.repeat(64))).catch((e) => e)
    expect(err).toBeInstanceOf(DownloadError)
    expect((err as DownloadError).code).toBe('checksum')
    expect(existsSync(partPath(dest))).toBe(false)
    expect(existsSync(dest)).toBe(false)
  })

  it('a corrupt resumed part fails the checksum (and is removed for a clean retry)', async () => {
    const dest = join(dir(), 'm.gguf')
    writeFileSync(partPath(dest), Buffer.alloc(70_000, 7))
    const err = await downloadFile(spec(dest)).catch((e) => e)
    expect((err as DownloadError).code).toBe('checksum')
    await downloadFile(spec(dest))
    expect(readFileSync(dest).equals(DATA)).toBe(true)
  })

  it('cancel keeps the part; the next call resumes it', async () => {
    const dest = join(dir(), 'm.gguf')
    const ctrl = new AbortController()
    const run = downloadFile(spec(dest, '/stall.gguf'), {
      signal: ctrl.signal,
      onProgress: (n) => {
        // The user presses cancel a moment after the stall (the written bytes are flushed by then).
        if (n >= 50_000) setTimeout(() => ctrl.abort(), 100)
      },
    })
    await expect(run).rejects.toThrow()
    expect(existsSync(dest)).toBe(false)
    const part = statSync(partPath(dest)).size
    expect(part).toBeGreaterThan(0)
    expect(part).toBeLessThanOrEqual(50_000)
    const before = srv.requests.length
    await downloadFile(spec(dest))
    expect(srv.requests[before]?.range).toBe(`bytes=${part}-`)
    expect(readFileSync(dest).equals(DATA)).toBe(true)
  })

  it('maps HTTP errors and skips finished files', async () => {
    const dest = join(dir(), 'm.gguf')
    const err = await downloadFile(spec(dest, '/missing.gguf')).catch((e) => e)
    expect(err).toBeInstanceOf(DownloadError)
    expect((err as DownloadError).message).toMatch(/HTTP 404/)
    writeFileSync(dest, DATA)
    const before = srv.requests.length
    await downloadFile(spec(dest))
    expect(srv.requests.length).toBe(before)
  })

  it('rejects a file larger than announced', async () => {
    const dest = join(dir(), 'm.gguf')
    const err = await downloadFile({ ...spec(dest), size: 1000 }).catch((e) => e)
    expect((err as DownloadError).code).toBe('size')
  })
})
