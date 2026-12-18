import { describe, expect, it } from 'vitest'
import { needsOcr, OCR_PARAMS, type OcrLine, ocrToBlocks, parseOcrMode } from './ocr.ts'
import { pageToParagraphs, withTimeout } from './ocr-tesseract.ts'

const line = (
  text: string,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  confidence = 90,
): OcrLine => ({
  text,
  confidence,
  bbox: { x0, y0, x1, y1 },
})

describe('parseOcrMode / needsOcr', () => {
  it('parses the three modes and rejects others', () => {
    expect(parseOcrMode('auto')).toBe('auto')
    expect(parseOcrMode('off')).toBe('off')
    expect(parseOcrMode('force')).toBe('force')
    expect(parseOcrMode('yes')).toBeNull()
  })

  it('off never, force always, auto below the character threshold', () => {
    expect(needsOcr('off', 0)).toBe(false)
    expect(needsOcr('force', 500)).toBe(true)
    expect(needsOcr('auto', 0)).toBe(true)
    expect(needsOcr('auto', OCR_PARAMS.minTextChars - 1)).toBe(true)
    expect(needsOcr('auto', OCR_PARAMS.minTextChars)).toBe(false)
  })
})

describe('ocrToBlocks', () => {
  it('maps a paragraph to one block: union box, mean line height, joined text', () => {
    const [b] = ocrToBlocks([
      { lines: [line('Gear box', 100, 50, 300, 90), line('ratios', 110, 95, 250, 145)] },
    ])
    expect(b).toEqual({ text: 'Gear box ratios', x: 100, y: 50, w: 200, h: 95, fontSize: 45 })
  })

  it('drops low-confidence, empty and degenerate lines, and paragraphs left empty', () => {
    const blocks = ocrToBlocks([
      {
        lines: [
          line('keep', 0, 0, 50, 20),
          line('noise', 0, 30, 50, 50, OCR_PARAMS.minConfidence - 1),
        ],
      },
      { lines: [line('   ', 0, 100, 50, 120)] },
      { lines: [line('flat', 0, 200, 50, 200)] },
      { lines: [] },
    ])
    expect(blocks.map((b) => b.text)).toEqual(['keep'])
    expect(blocks[0]?.h).toBe(20)
  })

  it('returns blocks in reading order (top to bottom, then left to right)', () => {
    const blocks = ocrToBlocks([
      { lines: [line('low', 10, 400, 110, 430)] },
      { lines: [line('right', 500, 100, 600, 130)] },
      { lines: [line('left', 10, 102, 110, 132)] },
    ])
    expect(blocks.map((b) => b.text)).toEqual(['left', 'right', 'low'])
  })

  it('normalises text (ligatures, whitespace) and handles an empty page', () => {
    expect(ocrToBlocks([{ lines: [line('ofﬁce   hours', 0, 0, 90, 20)] }])[0]?.text).toBe(
      'office hours',
    )
    expect(ocrToBlocks([])).toEqual([])
  })
})

describe('pageToParagraphs', () => {
  it('flattens tesseract blocks into paragraphs of lines', () => {
    const bbox = { x0: 1, y0: 2, x1: 3, y1: 4 }
    const l = { text: 'hi', confidence: 80, bbox, words: [] }
    const page = {
      blocks: [{ paragraphs: [{ lines: [l] }, { lines: [l, l] }] }, { paragraphs: [] }],
    }
    const out = pageToParagraphs(page as never)
    expect(out.map((p) => p.lines.length)).toEqual([1, 2])
    expect(out[0]?.lines[0]).toEqual({ text: 'hi', confidence: 80, bbox })
  })

  it('copes with a page without blocks', () => {
    expect(pageToParagraphs({ blocks: null })).toEqual([])
  })
})

describe('withTimeout', () => {
  it('passes the result through and rejects with the message when too slow', async () => {
    await expect(withTimeout(Promise.resolve(7), 50, 'late')).resolves.toBe(7)
    await expect(withTimeout(new Promise(() => {}), 10, 'too slow')).rejects.toThrow('too slow')
  })

  it('rejects at once with the abort reason (cancel during a stuck OCR start)', async () => {
    const ctrl = new AbortController()
    const t0 = Date.now()
    const waiting = withTimeout(new Promise(() => {}), 60_000, 'too slow', ctrl.signal)
    setTimeout(() => ctrl.abort(new Error('cancelled')), 10)
    await expect(waiting).rejects.toThrow('cancelled')
    expect(Date.now() - t0).toBeLessThan(5000)
    await expect(
      withTimeout(Promise.resolve(1), 50, 'late', AbortSignal.abort(new Error('gone'))),
    ).rejects.toThrow('gone')
  })
})
