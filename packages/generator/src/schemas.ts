import { MODE_CATALOGUE } from '@afterparty/engine'
import {
  conceptSchema,
  type ItemType,
  itemSchemas,
  packSchema,
  slideInfoSchema,
} from '@afterparty/pack-schema'
import { z } from 'zod'

/** Model output schemas, derived from @afterparty/pack-schema so the format has one source. */

const modeIds = MODE_CATALOGUE.map((m) => m.id) as [string, ...string[]]
const modeReason = z.strictObject({
  modeId: z.enum(modeIds),
  reason: z.string().min(1).max(160),
})
const hints = packSchema.shape.directorHints.shape

/** Step 1: concepts, slide info and director hints for the whole deck. */
export const planSchema = z.strictObject({
  title: z.string().min(1).max(120),
  language: z.enum(['en', 'de']),
  concepts: z.array(conceptSchema).min(1).max(15),
  slides: z.array(slideInfoSchema),
  deckSummary: hints.deckSummary.min(1),
  audienceGuess: z.string().min(1).max(200),
  suggestedArc: z.array(modeReason).max(8),
  avoidModes: z.array(modeReason).max(8),
})
export type Plan = z.infer<typeof planSchema>

const OMIT = { id: true, origin: true } as const

/** One item as the model writes it: no `id` (we number items) and no `origin` (always "ai"). */
export const draftItemSchemas = {
  mcq: itemSchemas.mcq.omit(OMIT),
  truefalse: itemSchemas.truefalse.omit(OMIT),
  oddOneOut: itemSchemas.oddOneOut.omit(OMIT),
  ordering: itemSchemas.ordering.omit(OMIT),
  matching: itemSchemas.matching.omit(OMIT),
  term: itemSchemas.term.omit(OMIT),
  bluff: itemSchemas.bluff.omit(OMIT),
  misconception: itemSchemas.misconception.omit(OMIT),
  label: itemSchemas.label.omit(OMIT),
  spotError: itemSchemas.spotError.omit(OMIT),
  puzzle: itemSchemas.puzzle.omit(OMIT),
  opinion: itemSchemas.opinion.omit(OMIT),
} as const satisfies Record<ItemType, z.ZodType>

export const draftItemSchema = z.discriminatedUnion('type', [
  draftItemSchemas.mcq,
  draftItemSchemas.truefalse,
  draftItemSchemas.oddOneOut,
  draftItemSchemas.ordering,
  draftItemSchemas.matching,
  draftItemSchemas.term,
  draftItemSchemas.bluff,
  draftItemSchemas.misconception,
  draftItemSchemas.label,
  draftItemSchemas.spotError,
  draftItemSchemas.puzzle,
  draftItemSchemas.opinion,
])
export type DraftItem = z.infer<typeof draftItemSchema>

/** Steps 2 and 3 (draft, repair): a list of items. Items are checked one by one afterwards. */
export const draftSchema = z.strictObject({ items: z.array(draftItemSchema) })

/** What the response is checked with: items stay `unknown` so one bad item does not sink all. */
export const draftEnvelopeSchema = z.object({ items: z.array(z.unknown()) })

export const SEVERITIES = ['critical', 'major', 'minor'] as const
export const REVIEW_ACTIONS = ['keep', 'fix', 'drop'] as const

/** Step 4: the independent review. Only items with a problem are listed. */
export const reviewSchema = z.strictObject({
  findings: z.array(
    z.strictObject({
      itemId: z.string().min(1),
      severity: z.enum(SEVERITIES),
      problem: z.string().min(1).max(400),
      action: z.enum(REVIEW_ACTIONS),
    }),
  ),
})
export type Review = z.infer<typeof reviewSchema>
export type Finding = Review['findings'][number]
