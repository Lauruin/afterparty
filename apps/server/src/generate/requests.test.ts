import { describe, expect, it } from 'vitest'
import { openAiBaseUrl, providerConfigSchema, startBodySchema } from './requests.ts'

const ok = (v: unknown) => startBodySchema.safeParse(v).success
const anthropic = { kind: 'anthropic', apiKey: 'sk-ant-0123456789' }

describe('startBodySchema', () => {
  it('accepts every provider kind', () => {
    expect(ok({ slug: 'gears', provider: anthropic })).toBe(true)
    expect(ok({ slug: 'gears', provider: { ...anthropic, model: 'claude-sonnet-5-5' } })).toBe(true)
    expect(
      ok({
        slug: 'g',
        provider: { kind: 'ollama', baseUrl: 'http://localhost:11434', model: 'qwen3-vl:8b' },
      }),
    ).toBe(true)
    expect(
      ok({
        slug: 'g',
        instructions: 'Audience: first-year students',
        slides: [1, 2, 5],
        provider: { kind: 'openai', baseUrl: 'https://lm.example/v1', model: 'Qwen/Qwen3-VL-8B' },
      }),
    ).toBe(true)
    expect(ok({ slug: 'g', provider: { kind: 'managed' } })).toBe(true)
  })

  it('rejects bad slugs, slides, URLs, models, keys and extra fields', () => {
    expect(ok({ slug: '../x', provider: anthropic })).toBe(false)
    expect(ok({ slug: 'g', slides: [0], provider: anthropic })).toBe(false)
    expect(ok({ slug: 'g', instructions: 'x'.repeat(4001), provider: anthropic })).toBe(false)
    expect(ok({ slug: 'g', provider: { kind: 'anthropic', apiKey: 'short' } })).toBe(false)
    expect(ok({ slug: 'g', provider: { kind: 'cloud', apiKey: 'sk-ant-0123456789' } })).toBe(false)
    expect(ok({ slug: 'g', provider: anthropic, extra: 1 })).toBe(false)
    const local = (baseUrl: string, model = 'm') =>
      providerConfigSchema.safeParse({ kind: 'openai', baseUrl, model }).success
    expect(local('file:///etc/passwd')).toBe(false)
    expect(local('http://user:pw@localhost:8080/v1')).toBe(false)
    expect(local('not a url')).toBe(false)
    expect(local('http://localhost:8080/v1', 'bad model; rm')).toBe(false)
    expect(local('http://localhost:8080/v1')).toBe(true)
  })
})

describe('openAiBaseUrl', () => {
  it('adds /v1 for Ollama and drops a pasted endpoint path', () => {
    expect(openAiBaseUrl('http://localhost:11434', 'ollama')).toBe('http://localhost:11434/v1')
    expect(openAiBaseUrl('http://localhost:11434/v1/', 'ollama')).toBe('http://localhost:11434/v1')
    expect(openAiBaseUrl('http://h:8080/v1/chat/completions', 'openai')).toBe('http://h:8080/v1')
    expect(openAiBaseUrl('https://h/api/', 'openai')).toBe('https://h/api')
  })
})
