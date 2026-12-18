import { createReadStream, readFileSync, realpathSync, statSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { isAbsolute, join, relative, resolve } from 'node:path'
import { strToU8, Zip, ZipDeflate, ZipPassThrough } from 'fflate'
import { HttpError } from '../http-util.ts'
import type { Deck } from './decks.ts'

/** Largest total of slide images a bundle may hold. */
export const MAX_BUNDLE_SLIDE_BYTES = 200 * 1024 * 1024

const SLIDE_NAME_RE = /^[A-Za-z0-9_-]{1,64}\.(png|webp|jpg|jpeg)$/

export type BundleEntry = { name: string; path: string; bytes: number }

/** True when `child` is `parent` or inside it (both absolute, already resolved). */
function inside(parent: string, child: string): boolean {
  const rel = relative(parent, child)
  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel)
}

/**
 * The slide files of a deck as zip entries `<slug>/slides/<file>`, from `ingest.pages[].image`.
 * Each path must name a plain file directly in `slides/` (after resolving links), so a crafted
 * ingest.json cannot pull other files into the zip. Throws 422 (bad path, missing slide) or 413.
 */
export function bundleSlides(deck: Deck, maxBytes = MAX_BUNDLE_SLIDE_BYTES): BundleEntry[] {
  const slidesDir = join(deck.dir, 'slides')
  let realSlides: string
  try {
    realSlides = realpathSync(slidesDir)
  } catch {
    throw new HttpError(422, 'the deck has no slides folder')
  }
  const out: BundleEntry[] = []
  const seen = new Set<string>()
  let total = 0
  for (const page of deck.ingest.pages) {
    const m = /^slides\/([^/\\]+)$/.exec(page.image)
    const file = m?.[1]
    if (!file || !SLIDE_NAME_RE.test(file)) {
      throw new HttpError(422, `slide ${page.index}: invalid image path in ingest.json`)
    }
    if (seen.has(file)) continue
    let path: string
    let bytes: number
    try {
      path = realpathSync(resolve(slidesDir, file))
      const st = statSync(path)
      if (!st.isFile()) throw new Error('not a file')
      bytes = st.size
    } catch {
      throw new HttpError(422, `slide ${page.index}: image file is missing`)
    }
    if (!inside(realSlides, path)) {
      throw new HttpError(422, `slide ${page.index}: image is outside the slides folder`)
    }
    total += bytes
    if (total > maxBytes) throw new HttpError(413, 'the slides are larger than 200 MB')
    seen.add(file)
    out.push({ name: `${deck.slug}/slides/${file}`, path, bytes })
  }
  return out
}

/** README.txt of a deck bundle: what it is and what to do with it. */
export function bundleReadme(deck: Deck): string {
  const { slug } = deck
  return [
    `Afterparty deck bundle: ${slug}`,
    '',
    `This folder is one slide deck as Afterparty read it: ${deck.ingest.pageCount} slides.`,
    '  ingest.json      the text of every slide, its text blocks (ids, positions) and the deck hash',
    '  slides/NNN.png   one image per slide (NNN = slide number, 001 = first slide)',
    '',
    'How to use it',
    '1. In Afterparty Studio, open Create > Import and press "Copy agent prompt".',
    '2. Give this folder (or this zip) and the prompt to an AI agent that can read files and',
    '   images, for example Claude Code, Codex or opencode.',
    `3. The agent writes ${slug}/pack.json and ${slug}/items/<type>.json.`,
    '4. Drop those files (or a zip of them) on the same Import page. Afterparty checks them',
    '   against this deck and shows any errors, which you can copy back to the agent.',
    '',
    'Do not edit ingest.json or the slides: the import is checked against the deck in Afterparty.',
    '',
  ].join('\n')
}

const FIXED_MTIME = new Date('2020-01-01T00:00:00Z')

/**
 * Streams the bundle zip: `<slug>/ingest.json`, `<slug>/README.txt` and the slides (stored, PNGs
 * are compressed already). Memory stays at one read chunk; the client's pace is respected.
 */
export async function sendBundle(
  req: IncomingMessage,
  res: ServerResponse,
  deck: Deck,
  slides: readonly BundleEntry[],
): Promise<void> {
  const ingest = readFileSync(join(deck.dir, 'ingest.json'))
  res.writeHead(200, {
    'content-type': 'application/zip',
    'content-disposition': `attachment; filename="afterparty-deck-${deck.slug}.zip"`,
    'x-content-type-options': 'nosniff',
    'cache-control': 'no-store',
  })
  if (req.method === 'HEAD') {
    res.end()
    return
  }
  let failed: Error | null = null
  const zip = new Zip((err, chunk, final) => {
    if (err) {
      failed = err
      return
    }
    if (res.destroyed) return
    res.write(chunk)
    if (final) res.end()
  })
  const gone = () => res.destroyed || failed !== null
  /** Waits until the client took the buffered bytes (or left). */
  const pace = () =>
    new Promise<void>((resolve) => {
      if (!res.writableNeedDrain || res.destroyed) return resolve()
      const done = () => {
        res.off('drain', done)
        res.off('close', done)
        resolve()
      }
      res.on('drain', done)
      res.on('close', done)
    })
  const small = (name: string, data: Uint8Array) => {
    const f = new ZipDeflate(name, { level: 6 })
    f.mtime = FIXED_MTIME
    zip.add(f)
    f.push(data, true)
  }
  try {
    small(`${deck.slug}/README.txt`, strToU8(bundleReadme(deck)))
    small(`${deck.slug}/ingest.json`, ingest)
    await pace()
    for (const s of slides) {
      if (gone()) break
      const f = new ZipPassThrough(s.name)
      f.mtime = FIXED_MTIME
      zip.add(f)
      for await (const chunk of createReadStream(s.path)) {
        if (gone()) break
        f.push(chunk as Buffer)
        await pace()
      }
      if (gone()) break
      f.push(new Uint8Array(0), true)
    }
    if (gone()) {
      zip.terminate()
      if (!res.destroyed) res.destroy()
      return
    }
    zip.end()
  } catch (e) {
    zip.terminate()
    res.destroy()
    throw e
  }
}
