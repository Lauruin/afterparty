import { z } from 'zod'

export const ITEM_TYPES = [
  'mcq',
  'truefalse',
  'oddOneOut',
  'ordering',
  'matching',
  'term',
  'bluff',
  'misconception',
  'label',
  'spotError',
  'puzzle',
  'opinion',
] as const

export type ItemType = (typeof ITEM_TYPES)[number]

/** Id prefix per item type: ids look like `<prefix>-<nnn>`. */
export const ITEM_ID_PREFIX = {
  mcq: 'mcq',
  truefalse: 'tf',
  oddOneOut: 'odd',
  ordering: 'ord',
  matching: 'mat',
  term: 'term',
  bluff: 'bluff',
  misconception: 'mis',
  label: 'lab',
  spotError: 'err',
  puzzle: 'puz',
  opinion: 'op',
} as const satisfies Record<ItemType, string>

export const BLOOM_LEVELS = ['remember', 'understand', 'apply', 'analyze', 'evaluate'] as const

const level = z.union([z.literal(1), z.literal(2), z.literal(3)])
const text = (max: number) => z.string().min(1).max(max)
const index = z.int().min(0)

export const evidenceSchema = z.strictObject({
  slide: z.int().min(1),
  quote: z.string().min(1).optional(),
  visual: z.string().min(1).optional(),
})

/** Fields shared by every item (pack-format.md §4.1). */
const common = {
  id: z.string().regex(/^[a-z]+-\d{3}$/, 'expected "<prefix>-<nnn>"'),
  conceptIds: z.array(z.string()).min(1),
  difficulty: level,
  bloom: z.enum(BLOOM_LEVELS),
  slideRefs: z.array(z.int().min(1)).min(1),
  evidence: z.array(evidenceSchema),
  explanation: text(200),
  origin: z.enum(['ai', 'manual']),
}

export const mcqSchema = z.strictObject({
  ...common,
  type: z.literal('mcq'),
  prompt: text(120),
  options: z.array(text(60)).min(3).max(4),
  correctIndex: index,
})

export const truefalseSchema = z.strictObject({
  ...common,
  type: z.literal('truefalse'),
  statement: text(120),
  isTrue: z.boolean(),
})

export const oddOneOutSchema = z.strictObject({
  ...common,
  type: z.literal('oddOneOut'),
  prompt: z.string().min(1),
  options: z.array(text(40)).length(4),
  oddIndex: index,
  reason: text(120),
})

export const orderingSchema = z.strictObject({
  ...common,
  type: z.literal('ordering'),
  prompt: z.string().min(1),
  /** Correct order. */
  steps: z.array(text(60)).min(3).max(7),
})

export const matchingSchema = z.strictObject({
  ...common,
  type: z.literal('matching'),
  prompt: z.string().min(1),
  pairs: z
    .array(z.strictObject({ left: text(30), right: text(60) }))
    .min(4)
    .max(6),
})

export const termSchema = z.strictObject({
  ...common,
  type: z.literal('term'),
  word: text(30),
  acceptedAnswers: z.array(z.string().min(1)),
  taboo: z.array(z.string().min(1)).min(3).max(5),
  /** 3 = easy to draw. */
  drawability: level,
  hint: z.string().min(1).optional(),
})

export const bluffSchema = z.strictObject({
  ...common,
  type: z.literal('bluff'),
  prompt: text(140).refine((s) => s.includes('____'), 'prompt must contain "____"'),
  answer: text(40),
  acceptedAnswers: z.array(z.string().min(1)),
  aiDecoys: z.array(text(40)).min(2).max(3),
})

export const misconceptionSchema = z.strictObject({
  ...common,
  type: z.literal('misconception'),
  prompt: text(100),
  truth: text(200),
  seeds: z.array(text(120)).length(3),
})

export const labelSchema = z.strictObject({
  ...common,
  type: z.literal('label'),
  slide: z.int().min(1),
  hiddenBlockIds: z.array(z.string()).min(3).max(6),
  distractorLabels: z.array(text(30)).max(2),
})

export const spotErrorSchema = z.strictObject({
  ...common,
  type: z.literal('spotError'),
  slide: z.int().min(1),
  targetBlockId: z.string(),
  original: z.string().min(1),
  altered: z.string().min(1),
  decoyBlockIds: z.array(z.string()).min(3).max(4),
})

export const puzzleSchema = z.strictObject({
  ...common,
  type: z.literal('puzzle'),
  slide: z.int().min(1),
  cols: z.int().min(3).max(4),
  rows: z.int().min(2).max(4),
})

export const opinionSchema = z.strictObject({
  ...common,
  type: z.literal('opinion'),
  statement: text(120),
  leftLabel: text(20),
  rightLabel: text(20),
  discussionPrompt: z.string().min(1),
})

export const itemSchema = z.discriminatedUnion('type', [
  mcqSchema,
  truefalseSchema,
  oddOneOutSchema,
  orderingSchema,
  matchingSchema,
  termSchema,
  bluffSchema,
  misconceptionSchema,
  labelSchema,
  spotErrorSchema,
  puzzleSchema,
  opinionSchema,
])

/** Per-type schemas by `type`, e.g. to validate one items file. */
export const itemSchemas = {
  mcq: mcqSchema,
  truefalse: truefalseSchema,
  oddOneOut: oddOneOutSchema,
  ordering: orderingSchema,
  matching: matchingSchema,
  term: termSchema,
  bluff: bluffSchema,
  misconception: misconceptionSchema,
  label: labelSchema,
  spotError: spotErrorSchema,
  puzzle: puzzleSchema,
  opinion: opinionSchema,
} as const satisfies Record<ItemType, z.ZodType>

export type Evidence = z.infer<typeof evidenceSchema>
export type Bloom = (typeof BLOOM_LEVELS)[number]
export type Item = z.infer<typeof itemSchema>
export type McqItem = z.infer<typeof mcqSchema>
export type TrueFalseItem = z.infer<typeof truefalseSchema>
export type OddOneOutItem = z.infer<typeof oddOneOutSchema>
export type OrderingItem = z.infer<typeof orderingSchema>
export type MatchingItem = z.infer<typeof matchingSchema>
export type TermItem = z.infer<typeof termSchema>
export type BluffItem = z.infer<typeof bluffSchema>
export type MisconceptionItem = z.infer<typeof misconceptionSchema>
export type LabelItem = z.infer<typeof labelSchema>
export type SpotErrorItem = z.infer<typeof spotErrorSchema>
export type PuzzleItem = z.infer<typeof puzzleSchema>
export type OpinionItem = z.infer<typeof opinionSchema>
