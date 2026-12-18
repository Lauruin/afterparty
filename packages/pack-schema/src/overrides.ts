import { z } from 'zod'
import { SCHEMA_VERSION } from './ingest.ts'
import { itemSchema } from './items.ts'

export const itemOverrideSchema = z.strictObject({
  status: z.enum(['active', 'disabled']).optional(),
  /** Partial item of the same type, merged shallowly over the generated item. */
  patch: z.record(z.string(), z.unknown()).optional(),
  editedAt: z.iso.datetime({ offset: true }),
})

export const overridesSchema = z.strictObject({
  schemaVersion: z.literal(SCHEMA_VERSION),
  items: z.record(z.string(), itemOverrideSchema),
  /** Items created by the presenter; origin must be "manual". */
  manualItems: z.array(itemSchema),
})

export type ItemOverride = z.infer<typeof itemOverrideSchema>
export type Overrides = z.infer<typeof overridesSchema>
