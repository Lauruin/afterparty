import { z } from 'zod'
import type { JsonSchema } from './types.ts'

/**
 * Which JSON Schema subset the target accepts.
 * - `anthropic`: structured outputs reject numeric/string/array-size constraints, so they are
 *   removed and restated as `description` text; our Zod validation checks them afterwards.
 * - `openai`: llama-server and Ollama compile the schema to a grammar and keep the constraints.
 */
export type SchemaDialect = 'anthropic' | 'openai'

const SAFE_INT = Number.MAX_SAFE_INTEGER
const ANTHROPIC_DROPPED = [
  'minimum',
  'maximum',
  'exclusiveMinimum',
  'exclusiveMaximum',
  'multipleOf',
  'minLength',
  'maxLength',
  'pattern',
  'maxItems',
] as const

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

/** Human-readable form of the constraints removed for Anthropic, e.g. "1 to 120 characters". */
function describeLimits(node: Record<string, unknown>): string[] {
  const out: string[] = []
  const range = (lo: unknown, hi: unknown, unit: string) => {
    const l = typeof lo === 'number' && lo > 0 ? lo : undefined
    const h = typeof hi === 'number' && hi !== SAFE_INT ? hi : undefined
    if (l !== undefined && h !== undefined)
      out.push(l === h ? `exactly ${l} ${unit}` : `${l} to ${h} ${unit}`)
    else if (h !== undefined) out.push(`at most ${h} ${unit}`)
    else if (l !== undefined) out.push(`at least ${l} ${unit}`)
  }
  range(node.minLength, node.maxLength, 'characters')
  range(node.minItems, node.maxItems, 'entries')
  if (typeof node.minimum === 'number' || typeof node.maximum === 'number') {
    range(node.minimum, node.maximum, '(value)')
  }
  if (typeof node.pattern === 'string') out.push(`matches /${node.pattern}/`)
  return out
}

function sanitize(node: unknown, dialect: SchemaDialect): unknown {
  if (Array.isArray(node)) return node.map((n) => sanitize(n, dialect))
  if (!isRecord(node)) return node
  const out: Record<string, unknown> = {}
  const limits = dialect === 'anthropic' ? describeLimits(node) : []
  for (const [key, value] of Object.entries(node)) {
    if (key === '$schema') continue
    // Zod's integer bounds are the safe-integer range: noise for every target.
    if ((key === 'maximum' && value === SAFE_INT) || (key === 'minimum' && value === -SAFE_INT)) {
      continue
    }
    if (dialect === 'anthropic') {
      if ((ANTHROPIC_DROPPED as readonly string[]).includes(key)) continue
      // Only 0 and 1 are accepted for minItems.
      if (key === 'minItems' && typeof value === 'number' && value > 1) continue
    }
    // Both targets support anyOf; oneOf (Zod's discriminated union) is not universal.
    out[key === 'oneOf' ? 'anyOf' : key] = sanitize(value, dialect)
  }
  if (limits.length > 0) {
    const prev = typeof out.description === 'string' ? `${out.description} ` : ''
    out.description = `${prev}(${limits.join(', ')})`
  }
  return out
}

/** JSON Schema of a Zod schema in the subset the target accepts (overview §8 v2). */
export function toModelSchema(schema: z.ZodType, dialect: SchemaDialect): JsonSchema {
  const raw = z.toJSONSchema(schema, { unrepresentable: 'any' })
  return sanitize(raw, dialect) as JsonSchema
}
