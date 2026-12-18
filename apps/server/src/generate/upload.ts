import { createWriteStream } from 'node:fs'
import { rm } from 'node:fs/promises'
import type { IncomingMessage } from 'node:http'
import { SLUG_RE, slugFromFileName } from '@afterparty/pack-schema'
import { z } from 'zod'
import { HttpError } from '../http-util.ts'

/** Largest deck the Studio accepts (a long talk with photos as PDF stays well below). */
export const MAX_UPLOAD_BYTES = 100 * 1024 * 1024

export type DeckKind = 'pdf' | 'pptx'

/** Query of `POST /api/generate/upload?name=<file name>&slug=<optional slug>`. */
export const uploadQuerySchema = z.strictObject({
  name: z.string().trim().min(1).max(200),
  slug: z.string().regex(SLUG_RE).optional(),
})

export type UploadQuery = z.infer<typeof uploadQuerySchema>

const PDF_MAGIC = Buffer.from('%PDF-')
const ZIP_MAGIC = Buffer.from([0x50, 0x4b, 0x03, 0x04])

/**
 * The deck type from its first bytes (the file name and content type are not trusted): `%PDF-`
 * or a ZIP container (a PPTX; anything else in a ZIP fails later in ingest with a clear error).
 */
export function detectDeckKind(head: Uint8Array): DeckKind | null {
  const b = Buffer.from(head.buffer, head.byteOffset, head.byteLength)
  if (b.subarray(0, PDF_MAGIC.length).equals(PDF_MAGIC)) return 'pdf'
  if (b.subarray(0, ZIP_MAGIC.length).equals(ZIP_MAGIC)) return 'pptx'
  return null
}

/** Slug of the new pack: the one asked for, else derived from the file name. */
export function uploadSlug(q: UploadQuery): string {
  return q.slug ?? slugFromFileName(q.name)
}

/**
 * A safe file name for the temporary copy, which ingest records as `meta.sourceFile`: no folder
 * part, only harmless characters, and the extension of the detected type.
 */
export function safeSourceName(name: string, kind: DeckKind): string {
  const base = (name.split(/[\\/]/).pop() ?? '').replace(/\.(pdf|pptx)$/i, '')
  const clean = base
    .replace(/[^\p{L}\p{N} ._()-]+/gu, '_')
    .replace(/^[. ]+/, '')
    .trim()
    .slice(0, 100)
  return `${clean || 'deck'}.${kind}`
}

/**
 * Streams the request body into `path` with a size cap and a magic-byte check on the first
 * bytes. Rejects with `HttpError` 413 (too large) or 415 (not a PDF/PPTX) and removes the partial
 * file; the rest of the body is drained and the handler closes the connection after answering.
 */
export function receiveDeck(
  req: IncomingMessage,
  path: string,
  maxBytes = MAX_UPLOAD_BYTES,
): Promise<{ kind: DeckKind; bytes: number }> {
  return new Promise((resolve, reject) => {
    const declared = Number(req.headers['content-length'])
    if (Number.isFinite(declared) && declared > maxBytes) {
      reject(new HttpError(413, 'file too large'))
      return
    }
    const out = createWriteStream(path, { flags: 'wx' })
    let bytes = 0
    let head = Buffer.alloc(0)
    let kind: DeckKind | null = null
    let failed = false
    const fail = (e: unknown) => {
      if (failed) return
      failed = true
      out.destroy()
      req.resume()
      void rm(path, { force: true }).finally(() => reject(e))
    }
    req.on('data', (chunk: Buffer) => {
      if (failed) return
      bytes += chunk.length
      if (bytes > maxBytes) return fail(new HttpError(413, 'file too large'))
      if (kind === null) {
        head = Buffer.concat([head, chunk]).subarray(0, PDF_MAGIC.length)
        if (head.length >= PDF_MAGIC.length) {
          kind = detectDeckKind(head)
          if (kind === null) return fail(new HttpError(415, 'not a PDF or PPTX file'))
        }
      }
      if (!out.write(chunk)) {
        req.pause()
        out.once('drain', () => req.resume())
      }
    })
    req.on('end', () => {
      if (failed) return
      const done = kind
      if (done === null) return fail(new HttpError(415, 'not a PDF or PPTX file'))
      out.end(() => {
        if (!failed) resolve({ kind: done, bytes })
      })
    })
    req.on('error', fail)
    out.on('error', fail)
  })
}
