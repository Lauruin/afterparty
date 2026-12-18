import { existsSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ingestPdf } from './ingest.ts'
import { withTimeout } from './ocr-tesseract.ts'

const DECK = resolve(import.meta.dirname, '../../../content/examples/bike-gears/deck.pdf')
const out = () => join(mkdtempSync(join(tmpdir(), 'ap-ingest-')), 'out')

describe('ingestPdf cancel', () => {
  it('stops before the first slide when the signal is already aborted', async () => {
    const outDir = out()
    const signal = AbortSignal.abort(new Error('cancelled'))
    await expect(ingestPdf({ pdfPath: DECK, outDir, signal })).rejects.toThrow('cancelled')
    expect(existsSync(join(outDir, 'ingest.json'))).toBe(false)
  })

  it('does not wait for a hanging OCR start once cancelled', async () => {
    const outDir = out()
    const ctrl = new AbortController()
    let started = false
    const run = ingestPdf({
      pdfPath: DECK,
      outDir,
      ocr: 'force',
      signal: ctrl.signal,
      // Like tesseract without language data and network: never ready.
      startOcr: (signal) => {
        started = true
        setTimeout(() => ctrl.abort(new Error('cancelled')), 20)
        return withTimeout(new Promise(() => {}), 60_000, 'too slow', signal)
      },
    })
    await expect(run).rejects.toThrow('cancelled')
    expect(started).toBe(true)
    expect(existsSync(join(outDir, 'ingest.json'))).toBe(false)
  }, 30_000)
})
