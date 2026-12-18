import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { draftSchema } from '../schemas.ts'
import { toModelSchema } from './json-schema.ts'

const sample = z.strictObject({
  prompt: z.string().min(1).max(120),
  options: z.array(z.string()).min(3).max(4),
  tags: z.array(z.string()).min(1),
  slide: z.int().min(1),
  id: z.string().regex(/^c-\d{2,}$/),
  kind: z.discriminatedUnion('type', [
    z.strictObject({ type: z.literal('a') }),
    z.strictObject({ type: z.literal('b') }),
  ]),
})

function keysDeep(node: unknown, out = new Set<string>()): Set<string> {
  if (Array.isArray(node)) for (const n of node) keysDeep(n, out)
  else if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) {
      out.add(k)
      keysDeep(v, out)
    }
  }
  return out
}

describe('toModelSchema', () => {
  it('anthropic: drops unsupported constraints and restates them as descriptions', () => {
    const s = toModelSchema(sample, 'anthropic') as {
      properties: Record<string, Record<string, unknown>>
    }
    const p = s.properties
    expect(p.prompt).toEqual({ type: 'string', description: '(1 to 120 characters)' })
    expect(p.options).toMatchObject({ type: 'array', description: '(3 to 4 entries)' })
    expect(p.options).not.toHaveProperty('minItems')
    // minItems 1 is supported and kept.
    expect(p.tags).toMatchObject({ minItems: 1 })
    expect(p.slide).toEqual({ type: 'integer', description: '(at least 1 (value))' })
    expect(p.id?.description).toContain('matches /^c-\\d{2,}$/')
    expect(p.kind).toHaveProperty('anyOf')
    expect(s).not.toHaveProperty('$schema')
    expect(s).toHaveProperty('additionalProperties', false)
  })

  it('openai: keeps grammar-friendly constraints, removes noise', () => {
    const s = toModelSchema(sample, 'openai') as {
      properties: Record<string, Record<string, unknown>>
    }
    expect(s.properties.prompt).toEqual({ type: 'string', minLength: 1, maxLength: 120 })
    expect(s.properties.slide).toEqual({ type: 'integer', minimum: 1 })
    expect(s.properties.kind).toHaveProperty('anyOf')
    expect(s).not.toHaveProperty('$schema')
  })

  it('the item draft schema has no keyword Anthropic rejects', () => {
    const keys = keysDeep(toModelSchema(draftSchema, 'anthropic'))
    for (const k of [
      'oneOf',
      'minLength',
      'maxLength',
      'minimum',
      'maximum',
      'pattern',
      'maxItems',
      '$schema',
    ]) {
      expect(keys.has(k), k).toBe(false)
    }
  })
})
