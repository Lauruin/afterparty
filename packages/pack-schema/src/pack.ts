import { z } from 'zod'
import { SCHEMA_VERSION } from './ingest.ts'

const level = z.union([z.literal(1), z.literal(2), z.literal(3)])

export const SLIDE_KINDS = [
  'title',
  'agenda',
  'text',
  'diagram',
  'chart',
  'table',
  'image',
  'quote',
  'closing',
  'other',
] as const

export const conceptSchema = z.strictObject({
  id: z.string().regex(/^c-\d{2,}$/, 'expected "c-01"'),
  name: z.string().min(1).max(40),
  summary: z.string().min(1).max(200),
  importance: level,
  slides: z.array(z.int().min(1)),
})

export const slideInfoSchema = z.strictObject({
  index: z.int().min(1),
  kind: z.enum(SLIDE_KINDS),
  title: z.string().optional(),
  include: z.boolean(),
  conceptIds: z.array(z.string()),
})

const modeReason = z.strictObject({ modeId: z.string().min(1), reason: z.string() })

export const packSchema = z.strictObject({
  schemaVersion: z.literal(SCHEMA_VERSION),
  meta: z.strictObject({
    slug: z.string().regex(/^[a-z0-9-]{1,40}$/, 'lowercase kebab-case, max 40 characters'),
    title: z.string().min(1),
    language: z.string().min(2),
    sourceFile: z.string().min(1),
    pdfSha256: z.string().regex(/^[0-9a-f]{64}$/, 'expected 64 lowercase hex characters'),
    createdAt: z.iso.datetime({ offset: true }),
    generator: z.strictObject({
      /** Who wrote the pack: the generate-pack skill, the in-app generator, or another agent via Studio import. */
      by: z.enum(['claude-code', 'api', 'import']),
      model: z.string().optional(),
      guideVersion: z.int(),
      /** In-app generation (T7.1): API shape used, `anthropic` or `openai` (OpenAI-compatible). */
      provider: z.enum(['anthropic', 'openai']).optional(),
      /** Presenter instructions sent with the deck (T7.12), kept for regeneration. */
      instructions: z.string().max(4000).optional(),
      /** Slides that generated items (T7.13); absent = all slides. Others were context only. */
      slides: z.array(z.int().min(1)).optional(),
    }),
    presenterContext: z.string().optional(),
  }),
  concepts: z.array(conceptSchema),
  slides: z.array(slideInfoSchema),
  directorHints: z.strictObject({
    deckSummary: z.string().max(400),
    audienceGuess: z.string().optional(),
    suggestedArc: z.array(modeReason).min(3).max(8),
    avoidModes: z.array(modeReason).optional(),
  }),
})

export type Concept = z.infer<typeof conceptSchema>
export type SlideInfo = z.infer<typeof slideInfoSchema>
export type PackJson = z.infer<typeof packSchema>
