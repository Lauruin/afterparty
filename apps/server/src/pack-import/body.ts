import type { IncomingMessage } from 'node:http'
import { SLUG_RE } from '@afterparty/pack-schema'
import { z } from 'zod'
import { HttpError } from '../http-util.ts'
import { MAX_FILE_BYTES, MAX_IMPORT_FILES } from './files.ts'

/** Largest JSON body of `POST /api/import` (the zip limit is in zip.ts). */
export const MAX_IMPORT_JSON_BYTES = 6 * 1024 * 1024

const flag = z.enum(['0', '1']).optional()

/** Query of `POST /api/import?slug=<slug>&commit=<0|1>&replace=<0|1>`. */
export const importQuerySchema = z.strictObject({
  slug: z.string().regex(SLUG_RE),
  commit: flag,
  replace: flag,
})

/** JSON body: the files as text. Names are only classified, never used as paths. */
export const importBodySchema = z.strictObject({
  files: z
    .array(
      z.strictObject({
        name: z.string().min(1).max(300),
        text: z.string().max(MAX_FILE_BYTES),
      }),
    )
    .min(1)
    .max(MAX_IMPORT_FILES),
})

export type BodyKind = 'json' | 'zip'

/**
 * The body format from the content type. Only non-form types are accepted, so a cross-site
 * form cannot send an import without a CORS preflight.
 */
export function importBodyKind(contentType: string | undefined): BodyKind {
  const type = (contentType ?? '').toLowerCase().split(';')[0]?.trim() ?? ''
  if (type === 'application/json') return 'json'
  if (type === 'application/zip' || type === 'application/octet-stream') return 'zip'
  throw new HttpError(415, 'expected application/json or application/zip')
}

/**
 * The raw request body up to `maxBytes`. A larger declared or actual body is refused with 413
 * right away (the handler then closes the connection, so the rest is not read).
 */
export function readRawBody(req: IncomingMessage, maxBytes: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const declared = Number(req.headers['content-length'])
    if (Number.isFinite(declared) && declared > maxBytes) {
      reject(new HttpError(413, 'body too large'))
      return
    }
    const chunks: Buffer[] = []
    let size = 0
    let failed = false
    req.on('data', (chunk: Buffer) => {
      if (failed) return
      size += chunk.length
      if (size > maxBytes) {
        failed = true
        chunks.length = 0
        reject(new HttpError(413, 'body too large'))
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      if (!failed) resolve(Buffer.concat(chunks))
    })
    req.on('error', (e) => {
      failed = true
      reject(e)
    })
  })
}
