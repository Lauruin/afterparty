import { existsSync } from 'node:fs'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { ingestPdf } from '../src/ingest.ts'
import type { IngestJson } from '../src/types.ts'
import { DIAGRAM_LABELS, PAGE_H, PAGE_W } from './make-fixture.ts'

const fixture = join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'fixture.pdf')

let dir: string
let ingest: IngestJson

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'ingest-test-'))
  const res = await ingestPdf({ pdfPath: fixture, outDir: dir, debug: true })
  if (res.status !== 'done') throw new Error(res.reason)
  ingest = res.ingest
}, 60_000)

afterAll(async () => {
  await rm(dir, { recursive: true, force: true })
})

describe('ingest fixture', () => {
  it('writes the document header', async () => {
    expect(ingest.pageCount).toBe(4)
    expect(ingest.pdfSha256).toMatch(/^[0-9a-f]{64}$/)
    expect(ingest.pages.map((p) => p.index)).toEqual([1, 2, 3, 4])
    expect(ingest.pages[0]).toMatchObject({ width: PAGE_W, height: PAGE_H, hasTextLayer: true })
    const onDisk = JSON.parse(await readFile(join(dir, 'ingest.json'), 'utf8')) as IngestJson
    expect(onDisk.pdfSha256).toBe(ingest.pdfSha256)
    expect(ingest.deckPalette.length).toBeGreaterThan(0)
    expect(ingest.deckPalette.length).toBeLessThanOrEqual(6)
    for (const c of ingest.deckPalette) expect(c).toMatch(/^#[0-9a-f]{6}$/)
  })

  it('keeps the diagram labels as separate blocks', () => {
    const texts = ingest.pages[1]?.blocks.map((b) => b.text) ?? []
    for (const l of DIAGRAM_LABELS) expect(texts).toContain(l.text)
    expect(texts).toContain('Parts of a drivetrain')
    expect(texts).toHaveLength(5)
  })

  it('uses normalised bboxes with the origin top-left', () => {
    const blocks = ingest.pages[1]?.blocks ?? []
    for (const b of blocks) {
      const [x, y, w, h] = b.bbox
      expect(x).toBeGreaterThanOrEqual(0)
      expect(y).toBeGreaterThanOrEqual(0)
      expect(x + w).toBeLessThanOrEqual(1)
      expect(y + h).toBeLessThanOrEqual(1)
    }
    const rear = blocks.find((b) => b.text === 'Rear cog')
    const chainring = blocks.find((b) => b.text === 'Chainring')
    expect(rear).toBeDefined()
    // Rear cog: baseline at PDF y=150 (from bottom), so near the bottom of the slide.
    expect(rear?.bbox[0]).toBeCloseTo(150 / PAGE_W, 2)
    expect(rear?.bbox[1]).toBeGreaterThan(0.6)
    expect(rear?.bbox[1]).toBeCloseTo((PAGE_H - 150 - 16) / PAGE_H, 1)
    // Chainring is above Rear cog on the slide.
    expect((chainring?.bbox[1] ?? 1) < (rear?.bbox[1] ?? 0)).toBe(true)
    expect(rear?.fontSize).toBeCloseTo(16 / PAGE_H, 1)
  })

  it('assigns stable ids in reading order and joins page text', () => {
    const p = ingest.pages[2]
    expect(p?.blocks.map((b) => b.id)).toEqual(['p3-b1', 'p3-b2', 'p3-b3'])
    expect(p?.text).toBe(
      'The gear ratio\nPedalling turns the front chainring.\nThe chain moves the rear cog.',
    )
  })

  it('marks the build step as a duplicate of the complete slide', () => {
    expect(ingest.pages.map((p) => p.dupOf)).toEqual([null, null, 4, null])
  })

  it('renders 1600 px PNG and 800 px WebP per slide, plus debug overlays', async () => {
    for (const p of ingest.pages) {
      const png = await sharp(join(dir, p.image)).metadata()
      expect(png.format).toBe('png')
      expect(png.width).toBe(1600)
      expect(png.height).toBe(900)
      const webp = await sharp(join(dir, p.imageSmall)).metadata()
      expect(webp.format).toBe('webp')
      expect(webp.width).toBe(800)
      expect(existsSync(join(dir, p.image.replace('.png', '.debug.png')))).toBe(true)
    }
  })

  it('stops when re-ingesting the same PDF without --force', async () => {
    const again = await ingestPdf({ pdfPath: fixture, outDir: dir })
    expect(again.status).toBe('skipped')
    const forced = await ingestPdf({ pdfPath: fixture, outDir: dir, force: true })
    expect(forced.status).toBe('done')
    // A forced re-render of every slide; slow when the whole repo's tests run in parallel.
  }, 30_000)
})
