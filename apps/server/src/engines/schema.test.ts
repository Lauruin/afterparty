import { describe, expect, it } from 'vitest'
import {
  engineEndpoint,
  engineUrls,
  engineView,
  sameAddress,
  saveBodySchema,
  testBodySchema,
} from './schema.ts'

describe('engineUrls', () => {
  it('Ollama: the root, with /v1 for chat and the root for /api/tags', () => {
    expect(engineUrls('ollama', 'http://localhost:11434')).toEqual({
      chat: 'http://localhost:11434/v1',
      ollamaRoot: 'http://localhost:11434',
    })
    expect(engineUrls('ollama', 'http://box/ollama/v1/').ollamaRoot).toBe('http://box/ollama')
  })

  it('llama-server and LM Studio: a bare address gets /v1, a path is kept', () => {
    expect(engineUrls('llamacpp', 'http://localhost:8080').chat).toBe('http://localhost:8080/v1')
    expect(engineUrls('lmstudio', 'http://localhost:1234/').chat).toBe('http://localhost:1234/v1')
    expect(engineUrls('lmstudio', 'http://localhost:1234/v1').chat).toBe('http://localhost:1234/v1')
    expect(engineUrls('llamacpp', 'http://localhost:8080').ollamaRoot).toBeNull()
  })

  it('other: taken as typed, a pasted /chat/completions is dropped', () => {
    expect(engineUrls('other', 'http://janas.local:9000').chat).toBe('http://janas.local:9000')
    expect(engineUrls('other', 'http://x/api/v1/chat/completions').chat).toBe('http://x/api/v1')
  })
})

describe('sameAddress', () => {
  it('ignores case and trailing slashes only', () => {
    expect(sameAddress('http://Host:1/', 'http://host:1')).toBe(true)
    expect(sameAddress('http://host:1', 'http://host:2')).toBe(false)
    expect(sameAddress('http://host:1', 'http://host:1/v1')).toBe(false)
  })
})

describe('engineView / engineEndpoint', () => {
  const e = {
    id: 'abcdef012345',
    name: 'Janas',
    kind: 'other',
    baseUrl: 'http://j:1/v1',
    model: 'm',
    apiKey: 'secret-key-1',
  } as const
  it('the view never contains the key', () => {
    const v = engineView(e)
    expect(v).toEqual({
      id: e.id,
      name: 'Janas',
      kind: 'other',
      baseUrl: e.baseUrl,
      model: 'm',
      hasKey: true,
    })
    expect(JSON.stringify(v)).not.toContain('secret')
    expect(engineView({ ...e, apiKey: undefined }).hasKey).toBe(false)
  })
  it('the endpoint carries the key only when there is one', () => {
    expect(engineEndpoint(e)).toEqual({
      baseUrl: 'http://j:1/v1',
      model: 'm',
      apiKey: 'secret-key-1',
    })
    expect(
      engineEndpoint({ ...e, kind: 'llamacpp', baseUrl: 'http://j:1', apiKey: undefined }),
    ).toEqual({
      baseUrl: 'http://j:1/v1',
      model: 'm',
    })
  })
})

describe('request schemas', () => {
  const ok = {
    name: ' My engine ',
    kind: 'ollama',
    baseUrl: 'http://localhost:11434',
    model: 'qwen3-vl:8b',
  }
  it('accept a normal save and trim the name', () => {
    expect(saveBodySchema.parse(ok).name).toBe('My engine')
    expect(saveBodySchema.parse({ ...ok, apiKey: '' }).apiKey).toBe('')
  })
  it('refuse unknown kinds, fields, credentials in the URL, empty names and odd model names', () => {
    expect(saveBodySchema.safeParse({ ...ok, kind: 'vllm' }).success).toBe(false)
    expect(saveBodySchema.safeParse({ ...ok, extra: 1 }).success).toBe(false)
    expect(saveBodySchema.safeParse({ ...ok, baseUrl: 'http://u:p@host' }).success).toBe(false)
    expect(saveBodySchema.safeParse({ ...ok, baseUrl: 'file:///etc/passwd' }).success).toBe(false)
    expect(saveBodySchema.safeParse({ ...ok, name: '   ' }).success).toBe(false)
    expect(saveBodySchema.safeParse({ ...ok, name: 'x'.repeat(41) }).success).toBe(false)
    expect(saveBodySchema.safeParse({ ...ok, model: 'a b' }).success).toBe(false)
    expect(saveBodySchema.safeParse({ ...ok, id: '../x' }).success).toBe(false)
  })
  it('a test may omit the model', () => {
    expect(
      testBodySchema.safeParse({ kind: 'lmstudio', baseUrl: 'http://localhost:1234' }).success,
    ).toBe(true)
    expect(testBodySchema.safeParse({ kind: 'lmstudio', baseUrl: 'ftp://x' }).success).toBe(false)
  })
})
