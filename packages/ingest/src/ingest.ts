import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import sharp from 'sharp'
import { getDocumentProxy, renderPageAsImage } from 'unpdf'
import { type MergedBlock, mergeBlocks, type TextBox } from './blocks.ts'
import { drawDebugOverlay } from './debug.ts'
import { detectDuplicates, dHash } from './duplicates.ts'
import { needsOcr, type OcrMode, ocrToBlocks, type Recognizer } from './ocr.ts'
import { deckPalette } from './palette.ts'
import type { IngestBlock, IngestJson, IngestPage } from './types.ts'

export const IMAGE_WIDTH = 1600
export const IMAGE_SMALL_WIDTH = 800
const PALETTE_SLIDES = 10
const ASCENT = 0.9
const DESCENT = 0.22

export interface IngestOptions {
  pdfPath: string
  /** The file the user gave when it is not the PDF (PPTX): its name and hash go into ingest.json. */
  source?: { path: string }
  /** Speaker notes by 1-based page number (PPTX). */
  notes?: Map<number, string>
  /** OCR for pages with no or almost no text (default `off`; the CLI passes `auto`). */
  ocr?: OcrMode
  /** Starts the recogniser on first use; its `close` runs when the ingest ends. */
  startOcr?: (
    signal?: AbortSignal,
  ) => Promise<{ recognize: Recognizer; close: () => Promise<void> }>
  outDir: string
  /** Cancel: checked between slides and while OCR starts; rejects with the abort reason. */
  signal?: AbortSignal
  force?: boolean
  debug?: boolean
  log?: (msg: string) => void
}

export type IngestResult =
  { status: 'done'; ingest: IngestJson; warnings: string[] } | { status: 'skipped'; reason: string }

// Shared with the Studio upload route and form (one implementation, in pack-schema).
export { slugFromFileName } from '@afterparty/pack-schema/slug'

const pad = (n: number) => String(n).padStart(3, '0')
const round4 = (n: number) => Math.round(Math.min(1, Math.max(0, n)) * 10000) / 10000

function toIngestBlocks(page: number, blocks: MergedBlock[], W: number, H: number): IngestBlock[] {
  return blocks.map((b, i) => {
    return {
      id: `p${page}-b${i + 1}`,
      text: b.text,
      bbox: [round4(b.x / W), round4(b.y / H), round4(b.w / W), round4(b.h / H)],
      fontSize: round4(b.fontSize / H),
    }
  })
}

export const sha256 = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex')

/** `skipped` result when `outDir` already holds an ingest.json and `force` is not set. */
export async function checkExisting(
  outDir: string,
  pdfSha256: string,
  force?: boolean,
): Promise<IngestResult | null> {
  const jsonPath = join(outDir, 'ingest.json')
  if (existsSync(jsonPath) && !force) {
    let existing: unknown
    try {
      existing = JSON.parse(await readFile(jsonPath, 'utf8'))
    } catch {
      existing = null
    }
    const sha = (existing as { pdfSha256?: unknown } | null)?.pdfSha256
    const reason =
      sha === pdfSha256
        ? `${jsonPath} already exists for this PDF (same sha256). Use --force to re-ingest.`
        : `${jsonPath} already exists (different or unreadable PDF hash). Use --force to overwrite.`
    return { status: 'skipped', reason }
  }
  return null
}

export async function ingestPdf(opts: IngestOptions): Promise<IngestResult> {
  const log = opts.log ?? (() => {})
  const bytes = await readFile(opts.pdfPath)
  const sourcePath = opts.source?.path ?? opts.pdfPath
  const pdfSha256 = opts.source ? sha256(await readFile(sourcePath)) : sha256(bytes)
  const jsonPath = join(opts.outDir, 'ingest.json')

  const existing = await checkExisting(opts.outDir, pdfSha256, opts.force)
  if (existing) return existing

  const slidesDir = join(opts.outDir, 'slides')
  await rm(slidesDir, { recursive: true, force: true })
  await mkdir(slidesDir, { recursive: true })

  // PDF.js takes ownership of the buffer, so hand it a copy.
  const pdf = await getDocumentProxy(new Uint8Array(bytes))
  const warnings: string[] = []
  const pages: IngestPage[] = []
  const pngs: Buffer[] = []
  const hashes: bigint[] = []
  const ocrMode = opts.ocr ?? 'off'
  let ocrFailed = false
  let ocr: Awaited<ReturnType<NonNullable<IngestOptions['startOcr']>>> | undefined

  try {
    for (let n = 1; n <= pdf.numPages; n++) {
      opts.signal?.throwIfAborted()
      const page = await pdf.getPage(n)
      const viewport = page.getViewport({ scale: 1 })
      const W = viewport.width
      const H = viewport.height

      const content = await page.getTextContent()
      const boxes: TextBox[] = []
      for (const item of content.items) {
        if (!('str' in item)) continue
        // Item rect in user space is [tx, ty] to [tx + width, ty + height]; the viewport flips y
        // (and applies page rotation), giving top-left-origin page coordinates.
        const tx = item.transform[4] as number
        const ty = item.transform[5] as number
        // item.height is about the font size; the glyph box spans descender to ascender around the
        // baseline, so the box is drawn from -DESCENT to +ASCENT x height (tight around the glyphs).
        const [x1, y1] = viewport.convertToViewportPoint(tx, ty - DESCENT * item.height)
        const [x2, y2] = viewport.convertToViewportPoint(tx + item.width, ty + ASCENT * item.height)
        boxes.push({
          str: item.str,
          x: Math.min(x1, x2),
          y: Math.min(y1, y2),
          w: Math.abs(x2 - x1),
          h: Math.abs(y2 - y1),
        })
      }
      let blocks = toIngestBlocks(n, mergeBlocks(boxes), W, H)

      const rendered = await renderPageAsImage(pdf, n, {
        canvasImport: () => import('@napi-rs/canvas'),
        width: IMAGE_WIDTH,
        format: 'png',
      })
      let png = Buffer.from(rendered)
      const meta = await sharp(png).metadata()
      if (meta.width !== IMAGE_WIDTH) png = await sharp(png).resize(IMAGE_WIDTH).png().toBuffer()
      let ocred = false
      const textChars = blocks.reduce((sum, b) => sum + b.text.length, 0)
      if (opts.startOcr && !ocrFailed && needsOcr(ocrMode, textChars)) {
        try {
          ocr ??= await opts.startOcr(opts.signal)
        } catch (err) {
          opts.signal?.throwIfAborted()
          // Language data missing and no network, say: `force` was asked for, so stop; `auto` carries on.
          if (ocrMode === 'force') throw err
          ocrFailed = true
          warnings.push(`OCR skipped: ${err instanceof Error ? err.message : String(err)}`)
        }
      }
      if (ocr && needsOcr(ocrMode, textChars)) {
        const found = ocrToBlocks(await ocr.recognize(png))
        // `auto` keeps a thin text layer when OCR finds nothing better.
        if (found.length > 0 || ocrMode === 'force') {
          const height = (await sharp(png).metadata()).height ?? IMAGE_WIDTH
          blocks = toIngestBlocks(n, found, IMAGE_WIDTH, height)
          ocred = true
        }
      }
      const webp = await sharp(png).resize(IMAGE_SMALL_WIDTH).webp({ quality: 80 }).toBuffer()

      const name = pad(n)
      const notes = opts.notes?.get(n)
      await writeFile(join(slidesDir, `${name}.png`), png)
      await writeFile(join(slidesDir, `${name}.webp`), webp)
      if (opts.debug) {
        await writeFile(join(slidesDir, `${name}.debug.png`), await drawDebugOverlay(png, blocks))
      }

      pngs.push(png)
      hashes.push(await dHash(png))
      pages.push({
        index: n,
        width: Math.round(W * 100) / 100,
        height: Math.round(H * 100) / 100,
        image: `slides/${name}.png`,
        imageSmall: `slides/${name}.webp`,
        hasTextLayer: blocks.length > 0,
        ...(ocred ? { ocr: true } : {}),
        dupOf: null,
        text: blocks.map((b) => b.text).join('\n'),
        blocks,
        ...(notes ? { notes } : {}),
      })
      log(`page ${n}/${pdf.numPages}: ${blocks.length} blocks${ocred ? ' (OCR)' : ''}`)
    }
  } finally {
    await pdf.loadingTask.destroy()
    await ocr?.close()
  }

  const lastNote = Math.max(0, ...(opts.notes?.keys() ?? []))
  if (lastNote > pages.length) {
    warnings.push(
      `The deck has speaker notes for slide ${lastNote} but the PDF has only ${pages.length} pages: notes may be misaligned.`,
    )
  }

  const dups = detectDuplicates(pages.map((p, i) => ({ hash: hashes[i] as bigint, text: p.text })))
  pages.forEach((p, i) => {
    p.dupOf = dups[i] ?? null
  })

  const withText = pages.filter((p) => p.hasTextLayer).length
  if (pages.length > 0 && withText / pages.length < 0.5) {
    warnings.push(
      `Only ${withText} of ${pages.length} pages have a text layer (scanned PDF?). Label and spot-the-mistake modes will be limited.`,
    )
  }

  const paletteSources = pngs.filter((_, i) => pages[i]?.dupOf === null).slice(0, PALETTE_SLIDES)
  const ingest: IngestJson = {
    schemaVersion: 1,
    sourceFile: basename(sourcePath),
    pdfSha256,
    pageCount: pages.length,
    createdAt: new Date().toISOString(),
    deckPalette: await deckPalette(paletteSources),
    pages,
  }
  await writeFile(jsonPath, `${JSON.stringify(ingest, null, 2)}\n`)
  return { status: 'done', ingest, warnings }
}
