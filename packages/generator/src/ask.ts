import type { z } from 'zod'
import { formatZodIssues } from './items.ts'
import type { CompletionRequest, Provider, Usage } from './provider/types.ts'

/** A schema as sent to the model (JSON Schema) plus the Zod schema the answer is checked with. */
export type StepSchema<T> = { name: string; json: Record<string, unknown>; check: z.ZodType<T> }

export type Answer<T> = { ok: true; value: T; model: string } | { ok: false; error: string }

/**
 * Parses a model's JSON answer. Local models sometimes wrap JSON in a code fence or add a
 * sentence around it, so the outermost {...} is tried as a fallback.
 */
export function parseJsonAnswer(text: string): { ok: true; value: unknown } | { ok: false } {
  const candidates = [text.trim()]
  const fence = /```(?:json)?\s*([\s\S]*?)```/.exec(text)
  if (fence?.[1]) candidates.push(fence[1].trim())
  const first = text.indexOf('{')
  const last = text.lastIndexOf('}')
  if (first >= 0 && last > first) candidates.push(text.slice(first, last + 1))
  for (const c of candidates) {
    try {
      return { ok: true, value: JSON.parse(c) }
    } catch {
      // try the next candidate
    }
  }
  return { ok: false }
}

/** One schema-constrained call: JSON parse + Zod check; usage is reported even on failure. */
export async function ask<T>(
  provider: Provider,
  req: Omit<CompletionRequest, 'schema' | 'schemaName'>,
  schema: StepSchema<T>,
  onUsage: (u: Usage) => void,
): Promise<Answer<T>> {
  const res = await provider.complete({ ...req, schema: schema.json, schemaName: schema.name })
  onUsage(res.usage)
  if (res.truncated)
    return { ok: false, error: 'the answer was cut off at the token limit; write less' }
  const parsed = parseJsonAnswer(res.text)
  if (!parsed.ok) return { ok: false, error: 'the answer is not valid JSON' }
  const r = schema.check.safeParse(parsed.value)
  if (!r.success) {
    const issues = formatZodIssues(r.error).slice(0, 10)
    return { ok: false, error: `the JSON does not match the schema: ${issues.join('; ')}` }
  }
  return { ok: true, value: r.data, model: res.model }
}
