import { z } from 'zod'

export const SCHEMA_VERSION = 1

const unit = z.number().min(0).max(1)
const hexColor = z.string().regex(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, 'expected a hex colour')

export const blockSchema = z.strictObject({
  id: z.string().regex(/^p\d+-b\d+$/, 'expected "p<page>-b<block>"'),
  text: z.string(),
  /** Normalised 0..1, origin top-left: [x, y, w, h]. */
  bbox: z.tuple([unit, unit, unit, unit]),
  /** Font height / page height. */
  fontSize: z.number().min(0),
})

export const pageSchema = z.strictObject({
  index: z.int().min(1),
  width: z.number().positive(),
  height: z.number().positive(),
  image: z.string(),
  imageSmall: z.string(),
  hasTextLayer: z.boolean(),
  /** True when the blocks come from OCR (T7.3) rather than a PDF text layer. */
  ocr: z.boolean().optional(),
  dupOf: z.int().min(1).nullable(),
  text: z.string(),
  blocks: z.array(blockSchema),
  /** Speaker notes of the slide (PPTX input, T7.2): context for the generator, not shown in a game. */
  notes: z.string().optional(),
})

export const ingestSchema = z.strictObject({
  schemaVersion: z.literal(SCHEMA_VERSION),
  sourceFile: z.string().min(1),
  pdfSha256: z.string().regex(/^[0-9a-f]{64}$/, 'expected 64 lowercase hex characters'),
  pageCount: z.int().min(1),
  createdAt: z.iso.datetime({ offset: true }),
  deckPalette: z.array(hexColor).max(6),
  pages: z.array(pageSchema),
})

export type Block = z.infer<typeof blockSchema>
export type Page = z.infer<typeof pageSchema>
export type Ingest = z.infer<typeof ingestSchema>
