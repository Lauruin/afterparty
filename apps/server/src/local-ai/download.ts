import { createHash, type Hash } from 'node:crypto'
import { createReadStream, createWriteStream, existsSync } from 'node:fs'
import { mkdir, rename, rm, stat } from 'node:fs/promises'
import { dirname } from 'node:path'
import { Readable, Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import type { ReadableStream as WebReadableStream } from 'node:stream/web'

export type DownloadErrorCode = 'http' | 'network' | 'checksum' | 'size' | 'resolve' | 'disk'

/** A failed download step; the message is safe to show (no paths, no secrets). */
export class DownloadError extends Error {
  constructor(
    readonly code: DownloadErrorCode,
    message: string,
  ) {
    super(message)
  }
}

/** One file to fetch: the URL is built by us from a preset or the pinned release, never sent by a client. */
export type DownloadSpec = { url: string; dest: string; size: number; sha256: string }

export type DownloadOptions = {
  signal?: AbortSignal
  /** Bytes of this file on disk so far (resumed part included). */
  onProgress?: (doneBytes: number) => void
  fetch?: typeof fetch
  headers?: Record<string, string>
}

export const partPath = (dest: string) => `${dest}.part`

async function sizeOf(path: string): Promise<number> {
  try {
    return (await stat(path)).size
  } catch {
    return 0
  }
}

async function hashFile(path: string, hash: Hash) {
  for await (const chunk of createReadStream(path)) hash.update(chunk as Buffer)
}

/**
 * Streams `spec.url` into `<dest>.part`, resumes an earlier part with an HTTP Range request,
 * checks size and sha256, then renames the part to `dest`. A cancel (signal) keeps the part
 * for the next resume; a checksum mismatch deletes it.
 */
export async function downloadFile(spec: DownloadSpec, opts: DownloadOptions = {}): Promise<void> {
  if (existsSync(spec.dest) && (await sizeOf(spec.dest)) === spec.size) return
  const doFetch = opts.fetch ?? fetch
  const part = partPath(spec.dest)
  await mkdir(dirname(spec.dest), { recursive: true })
  let start = await sizeOf(part)
  if (start > spec.size) {
    await rm(part, { force: true })
    start = 0
  }
  let hash = createHash('sha256')
  if (start > 0) await hashFile(part, hash)
  opts.onProgress?.(start)

  if (start < spec.size) {
    let res: Response
    try {
      res = await doFetch(spec.url, {
        headers: { ...opts.headers, ...(start > 0 ? { range: `bytes=${start}-` } : {}) },
        redirect: 'follow',
        signal: opts.signal,
      })
    } catch (e) {
      if (opts.signal?.aborted) throw e
      throw new DownloadError('network', `download failed: ${(e as Error).message}`)
    }
    const resumed =
      res.status === 206 && (res.headers.get('content-range') ?? '').startsWith(`bytes ${start}-`)
    if (res.status === 416) {
      await rm(part, { force: true })
      throw new DownloadError('http', 'the server refused to resume; try again')
    }
    if (!(res.ok && (res.status === 200 || resumed)) || !res.body) {
      await res.body?.cancel()
      throw new DownloadError('http', `download failed: HTTP ${res.status}`)
    }
    if (!resumed && start > 0) {
      // The server ignored the Range header: start over.
      start = 0
      hash = createHash('sha256')
    }
    let done = start
    const count = new Transform({
      transform(chunk: Buffer, _enc, cb) {
        done += chunk.length
        if (done > spec.size) {
          cb(new DownloadError('size', 'the file is larger than expected'))
          return
        }
        hash.update(chunk)
        opts.onProgress?.(done)
        cb(null, chunk)
      },
    })
    try {
      await pipeline(
        Readable.fromWeb(res.body as WebReadableStream<Uint8Array>),
        count,
        createWriteStream(part, { flags: start > 0 ? 'a' : 'w' }),
        { signal: opts.signal },
      )
    } catch (e) {
      if (opts.signal?.aborted || e instanceof DownloadError) throw e
      throw new DownloadError('network', `download interrupted: ${(e as Error).message}`)
    }
  }

  const size = await sizeOf(part)
  if (size !== spec.size) {
    throw new DownloadError(
      'size',
      `incomplete download (${size} of ${spec.size} bytes); try again`,
    )
  }
  if (hash.digest('hex') !== spec.sha256.toLowerCase()) {
    await rm(part, { force: true })
    throw new DownloadError('checksum', 'checksum mismatch: the file was deleted, try again')
  }
  await rename(part, spec.dest)
}
