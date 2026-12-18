import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { FakeProvider } from '../test/fake-provider.ts'
import { ask, parseJsonAnswer } from './ask.ts'

describe('parseJsonAnswer', () => {
  it('accepts plain JSON, fenced JSON and JSON inside prose', () => {
    expect(parseJsonAnswer('{"a":1}')).toEqual({ ok: true, value: { a: 1 } })
    expect(parseJsonAnswer('```json\n{"a":2}\n```')).toEqual({ ok: true, value: { a: 2 } })
    expect(parseJsonAnswer('Here you go: {"a":3} Enjoy!')).toEqual({ ok: true, value: { a: 3 } })
    expect(parseJsonAnswer('nothing')).toEqual({ ok: false })
  })
})

describe('ask', () => {
  const schema = { name: 's', json: {}, check: z.object({ a: z.number() }) }

  it('reports usage and schema problems', async () => {
    const usage: number[] = []
    const p = new FakeProvider({ s: { a: 'x' } })
    const r = await ask(p, { system: '', user: [] }, schema, (u) => usage.push(u.inputTokens))
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining('a:') })
    expect(usage).toEqual([100])
  })

  it('treats a truncated answer as unusable', async () => {
    const p = new FakeProvider({ s: { a: 1 } })
    p.complete = async () => ({
      text: '{"a":1',
      usage: { inputTokens: 1, outputTokens: 1, cacheReadTokens: 0 },
      model: 'm',
      truncated: true,
    })
    const r = await ask(p, { system: '', user: [] }, schema, () => {})
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining('token limit') })
  })
})
