// OCR fallback for slides without a text layer (T7.3). Pure mapping from recognizer output to
// blocks; the tesseract.js binding lives in ocr-tesseract.ts so tests can inject a mock recognizer.

import { type MergedBlock, readingOrder } from './blocks.ts'
import { joinLines, normaliseText } from './text.ts'

export type OcrMode = 'auto' | 'off' | 'force'

export const OCR_MODES: readonly OcrMode[] = ['auto', 'off', 'force']

/** One recognised text line, in image pixels (origin top-left). */
export interface OcrLine {
  text: string
  /** 0..100. */
  confidence: number
  bbox: { x0: number; y0: number; x1: number; y1: number }
}

/** Lines the recogniser grouped into one paragraph. */
export interface OcrParagraph {
  lines: OcrLine[]
}

/** PNG bytes of one slide in, recognised paragraphs out. */
export type Recognizer = (png: Buffer) => Promise<OcrParagraph[]>

export const OCR_PARAMS = {
  /** `auto` runs OCR on a page whose text layer holds fewer characters than this. */
  minTextChars: 12,
  /** Lines below this confidence are noise (halftone, logos) and dropped. */
  minConfidence: 55,
} as const

export function parseOcrMode(value: string): OcrMode | null {
  return (OCR_MODES as readonly string[]).includes(value) ? (value as OcrMode) : null
}

/** Whether to OCR a page, given the characters its text layer produced. */
export function needsOcr(mode: OcrMode, textLayerChars: number): boolean {
  if (mode === 'off') return false
  if (mode === 'force') return true
  return textLayerChars < OCR_PARAMS.minTextChars
}

/**
 * Recognised paragraphs to blocks in reading order. Drops empty or low-confidence lines and
 * paragraphs left with no line; the block box is the union of its lines, fontSize their mean height.
 */
export function ocrToBlocks(paragraphs: OcrParagraph[]): MergedBlock[] {
  const blocks: MergedBlock[] = []
  for (const p of paragraphs) {
    const lines = p.lines
      .map((l) => ({ ...l, text: normaliseText(l.text) }))
      .filter((l) => l.text !== '' && l.confidence >= OCR_PARAMS.minConfidence)
      .filter((l) => l.bbox.x1 > l.bbox.x0 && l.bbox.y1 > l.bbox.y0)
    if (lines.length === 0) continue
    const x0 = Math.min(...lines.map((l) => l.bbox.x0))
    const y0 = Math.min(...lines.map((l) => l.bbox.y0))
    const x1 = Math.max(...lines.map((l) => l.bbox.x1))
    const y1 = Math.max(...lines.map((l) => l.bbox.y1))
    const heights = lines.map((l) => l.bbox.y1 - l.bbox.y0)
    blocks.push({
      text: joinLines(lines.map((l) => l.text)),
      x: x0,
      y: y0,
      w: x1 - x0,
      h: y1 - y0,
      fontSize: heights.reduce((s, h) => s + h, 0) / heights.length,
    })
  }
  return readingOrder(blocks)
}
