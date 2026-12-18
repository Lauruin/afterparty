import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { ingestPdf, slugFromFileName } from './ingest.ts'
import { ingestPptx } from './ingest-pptx.ts'
import { parseOcrMode } from './ocr.ts'
import { OCR_DIR_ENV, startTesseract } from './ocr-tesseract.ts'
import { UserError } from './user-error.ts'

const USAGE =
  'Usage: pnpm ingest <deck.pdf|deck.pptx> [--slug <slug>] [--out <dir>] [--force] [--debug]\n' +
  `       [--ocr auto|off|force] [--ocr-dir <dir>]  (language data dir, default env ${OCR_DIR_ENV} or .cache/tesseract)`
const repoRoot = resolve(fileURLToPath(import.meta.url), '../../../..')

async function main(): Promise<number> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      slug: { type: 'string' },
      out: { type: 'string' },
      force: { type: 'boolean', default: false },
      debug: { type: 'boolean', default: false },
      ocr: { type: 'string', default: 'auto' },
      'ocr-dir': { type: 'string' },
    },
  })
  const [pdfArg] = positionals
  if (!pdfArg || positionals.length > 1) {
    console.error(USAGE)
    return 2
  }
  const pdfPath = resolve(pdfArg)
  if (!existsSync(pdfPath)) {
    console.error(`File not found: ${pdfPath}`)
    return 2
  }
  const ocr = parseOcrMode(values.ocr)
  if (!ocr) {
    console.error(`Invalid --ocr "${values.ocr}": use auto, off or force.`)
    return 2
  }
  const ocrDir = resolve(
    values['ocr-dir'] ?? process.env[OCR_DIR_ENV] ?? join(repoRoot, '.cache', 'tesseract'),
  )
  const slug = values.slug ?? slugFromFileName(pdfPath)
  if (!/^[a-z0-9-]{1,40}$/.test(slug)) {
    console.error(`Invalid slug "${slug}": use [a-z0-9-], max 40 characters.`)
    return 2
  }
  const outDir = values.out ? resolve(values.out) : join(repoRoot, 'content', 'packs', slug)

  const common = {
    outDir,
    ocr,
    startOcr: () => startTesseract(ocrDir),
    force: values.force,
    debug: values.debug,
    log: (m: string) => console.log(m),
  }
  const result = /\.pptx$/i.test(pdfPath)
    ? await ingestPptx({ ...common, pptxPath: pdfPath })
    : await ingestPdf({ ...common, pdfPath })
  if (result.status === 'skipped') {
    console.log(result.reason)
    return 1
  }
  for (const w of result.warnings) console.warn(`WARNING: ${w}`)
  const { ingest } = result
  const dups = ingest.pages.filter((p) => p.dupOf !== null).map((p) => `${p.index}->${p.dupOf}`)
  console.log(
    `Wrote ${join(outDir, 'ingest.json')}: ${ingest.pageCount} pages, ` +
      `${ingest.pages.reduce((s, p) => s + p.blocks.length, 0)} blocks, ` +
      `duplicates: ${dups.length ? dups.join(', ') : 'none'}, palette: ${ingest.deckPalette.join(' ')}`,
  )
  return 0
}

main().then(
  (code) => {
    // Exit explicitly: a stuck tesseract worker thread would keep the process alive.
    process.exit(code)
  },
  (err) => {
    console.error(err instanceof UserError ? err.message : err)
    process.exit(1)
  },
)
