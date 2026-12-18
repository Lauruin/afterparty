import { createHash } from 'node:crypto'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ingestPdf } from '../src/ingest.ts'
import { OCR_PARAMS, type OcrParagraph, type Recognizer } from '../src/ocr.ts'

const fixture = join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'fixture.pdf')

let dir: string
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'ingest-opt-'))
})
afterEach(async () => {
  await rm(dir, { recursive: true, force: true })
})

const paragraph: OcrParagraph = {
  lines: [{ text: 'Scanned title', confidence: 95, bbox: { x0: 160, y0: 80, x1: 800, y1: 160 } }],
}

function mockOcr(found: OcrParagraph[]) {
  const recognize = vi.fn<Recognizer>(async () => found)
  const close = vi.fn(async () => {})
  const startOcr = vi.fn(async () => ({ recognize, close }))
  return { recognize, close, startOcr }
}

describe('OCR in ingestPdf', { timeout: 60_000 }, () => {
  it('force: replaces every page text with mapped OCR blocks, marks pages, closes the worker', async () => {
    const m = mockOcr([paragraph])
    const res = await ingestPdf({
      pdfPath: fixture,
      outDir: dir,
      ocr: 'force',
      startOcr: m.startOcr,
    })
    if (res.status !== 'done') throw new Error(res.reason)
    expect(m.startOcr).toHaveBeenCalledTimes(1)
    expect(m.recognize).toHaveBeenCalledTimes(4)
    expect(m.close).toHaveBeenCalledTimes(1)
    const page = res.ingest.pages[0]
    expect(page).toMatchObject({ ocr: true, hasTextLayer: true, text: 'Scanned title' })
    // 1600 px wide image, 16:9 page -> 900 px high.
    expect(page?.blocks[0]).toMatchObject({ id: 'p1-b1', bbox: [0.1, 0.0889, 0.4, 0.0889] })
  })

  it('auto: only pages with almost no text are recognised', async () => {
    const plain = await ingestPdf({ pdfPath: fixture, outDir: dir })
    if (plain.status !== 'done') throw new Error(plain.reason)
    const thin = plain.ingest.pages.filter((p) => p.text.length < OCR_PARAMS.minTextChars)
    const m = mockOcr([paragraph])
    const res = await ingestPdf({
      pdfPath: fixture,
      outDir: dir,
      force: true,
      ocr: 'auto',
      startOcr: m.startOcr,
    })
    if (res.status !== 'done') throw new Error(res.reason)
    expect(m.recognize).toHaveBeenCalledTimes(thin.length)
    expect(m.startOcr).toHaveBeenCalledTimes(thin.length > 0 ? 1 : 0)
    expect(res.ingest.pages.filter((p) => p.ocr).map((p) => p.index)).toEqual(
      thin.map((p) => p.index),
    )
  })

  it('off (the default) does not touch the recogniser', async () => {
    const m = mockOcr([paragraph])
    await ingestPdf({ pdfPath: fixture, outDir: dir, startOcr: m.startOcr })
    expect(m.startOcr).not.toHaveBeenCalled()
  })

  it('auto: a recogniser that cannot start becomes a warning; force rethrows', async () => {
    const probe = await ingestPdf({ pdfPath: fixture, outDir: dir })
    if (probe.status !== 'done') throw new Error(probe.reason)
    const thinPages = probe.ingest.pages.filter(
      (p) => p.text.length < OCR_PARAMS.minTextChars,
    ).length
    const startOcr = async () => {
      throw new Error('no language data')
    }
    const auto = await ingestPdf({
      pdfPath: fixture,
      outDir: dir,
      ocr: 'auto',
      startOcr,
      force: true,
    })
    if (auto.status !== 'done') throw new Error(auto.reason)
    expect(auto.warnings.some((w) => w.includes('no language data'))).toBe(thinPages > 0)
    await expect(
      ingestPdf({ pdfPath: fixture, outDir: dir, ocr: 'force', startOcr, force: true }),
    ).rejects.toThrow('no language data')
  })
})

describe('notes and source in ingestPdf', { timeout: 60_000 }, () => {
  it('stores notes per page and warns when they run past the page count', async () => {
    const res = await ingestPdf({
      pdfPath: fixture,
      outDir: dir,
      notes: new Map([
        [2, 'Mention the chain.'],
        [9, 'orphan'],
      ]),
    })
    if (res.status !== 'done') throw new Error(res.reason)
    expect(res.ingest.pages[1]?.notes).toBe('Mention the chain.')
    expect(res.ingest.pages[0]).not.toHaveProperty('notes')
    expect(res.warnings.join(' ')).toContain('speaker notes for slide 9')
  })

  it('names the original file and hashes it when a source is given', async () => {
    const src = join(dir, 'deck.pptx')
    await writeFile(src, 'not really a pptx')
    const out = join(dir, 'out')
    const res = await ingestPdf({ pdfPath: fixture, outDir: out, source: { path: src } })
    if (res.status !== 'done') throw new Error(res.reason)
    expect(res.ingest.sourceFile).toBe('deck.pptx')
    expect(res.ingest.pdfSha256).toBe(
      createHash('sha256').update('not really a pptx').digest('hex'),
    )
  })
})
