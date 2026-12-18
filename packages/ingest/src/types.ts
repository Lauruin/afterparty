// Ingest output type. Mirrors docs/pack-format.md §2; to be swapped for the pack-schema type later.

export interface IngestBlock {
  /** "p3-b7": page 3, block 7 (1-based, reading order). */
  id: string
  text: string
  /** Normalised 0..1, origin top-left: [x, y, w, h]. */
  bbox: [x: number, y: number, w: number, h: number]
  /** Font height / page height. */
  fontSize: number
}

export interface IngestPage {
  /** 1-based. */
  index: number
  /** PDF units (points). */
  width: number
  height: number
  /** "slides/001.png" */
  image: string
  /** "slides/001.webp" */
  imageSmall: string
  hasTextLayer: boolean
  /** The blocks come from OCR, not from a text layer. */
  ocr?: boolean
  /** This page is an earlier build step of page `dupOf`. */
  dupOf: number | null
  text: string
  blocks: IngestBlock[]
  /** Speaker notes (PPTX only). */
  notes?: string
}

export interface IngestJson {
  schemaVersion: 1
  sourceFile: string
  pdfSha256: string
  pageCount: number
  createdAt: string
  deckPalette: string[]
  pages: IngestPage[]
}
