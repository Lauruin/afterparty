import { existsSync, readFileSync } from 'node:fs'
import { extname, isAbsolute, join, relative, resolve } from 'node:path'
import { type Ingest, ingestSchema, type Page } from '@afterparty/pack-schema'
import type { ImagePart } from './provider/types.ts'

export class GeneratorInputError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'GeneratorInputError'
  }
}

/** Reads and schema-checks `ingest.json` of a pack directory (written by `pnpm ingest`). */
export function readIngest(packDir: string): Ingest {
  const path = join(packDir, 'ingest.json')
  if (!existsSync(path)) {
    throw new GeneratorInputError(`${path} not found: run "pnpm ingest <deck>" first`)
  }
  let raw: unknown
  try {
    raw = JSON.parse(readFileSync(path, 'utf8'))
  } catch {
    throw new GeneratorInputError(`${path} is not valid JSON`)
  }
  const r = ingestSchema.safeParse(raw)
  if (!r.success) throw new GeneratorInputError(`${path} does not match the ingest schema`)
  return r.data
}

const MEDIA_TYPES: Record<string, ImagePart['mediaType']> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
}

/** The host-size slide image as a base64 part (PNG: readable by every vision server). */
export function slideImage(packDir: string, page: Page): ImagePart {
  const mediaType = MEDIA_TYPES[extname(page.image).toLowerCase()]
  if (!mediaType)
    throw new GeneratorInputError(`slide ${page.index}: unsupported image ${page.image}`)
  const path = resolve(packDir, page.image)
  const rel = relative(resolve(packDir), path)
  if (rel.startsWith('..') || isAbsolute(rel)) {
    throw new GeneratorInputError(`slide ${page.index}: image path leaves the pack folder`)
  }
  if (!existsSync(path)) throw new GeneratorInputError(`slide ${page.index}: ${path} not found`)
  return { type: 'image', mediaType, base64: readFileSync(path).toString('base64') }
}
