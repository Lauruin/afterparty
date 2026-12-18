import { describe, expect, it } from 'vitest'
import { parseCliArgs } from './cli-args.ts'

describe('parseCliArgs', () => {
  it('reads the Anthropic key from the environment only', () => {
    const r = parseCliArgs(['talk', '--slides', '1-5,8'], { ANTHROPIC_API_KEY: 'sk-ant-xyz' })
    expect(r).toEqual({
      ok: true,
      options: {
        slug: 'talk',
        provider: 'anthropic',
        apiKey: 'sk-ant-xyz',
        slides: '1-5,8',
        review: true,
        cache: true,
      },
    })
    expect(parseCliArgs(['talk'], {})).toMatchObject({
      ok: false,
      error: expect.stringContaining('ANTHROPIC_API_KEY'),
    })
  })

  it('rejects a key flag instead of accepting it', () => {
    expect(parseCliArgs(['talk', '--api-key', 'sk-1'], { ANTHROPIC_API_KEY: 'k' })).toMatchObject({
      ok: false,
    })
  })

  it('needs a model for openai-compatible servers; the key is optional', () => {
    expect(parseCliArgs(['talk', '--provider', 'openai'], {})).toMatchObject({ ok: false })
    const r = parseCliArgs(
      [
        'talk',
        '--provider',
        'openai',
        '--model',
        'qwen3-vl:8b',
        '--base-url',
        'http://localhost:11434/v1',
        '--no-review',
        '--batch-size',
        '2',
      ],
      {},
    )
    expect(r).toEqual({
      ok: true,
      options: {
        slug: 'talk',
        provider: 'openai',
        model: 'qwen3-vl:8b',
        baseUrl: 'http://localhost:11434/v1',
        batchSize: 2,
        review: false,
        cache: true,
      },
    })
  })

  it('validates provider, batch size and effort', () => {
    const env = { ANTHROPIC_API_KEY: 'k' }
    expect(parseCliArgs(['t', '--provider', 'gemini'], env)).toMatchObject({ ok: false })
    expect(parseCliArgs(['t', '--batch-size', '0'], env)).toMatchObject({ ok: false })
    expect(parseCliArgs(['t', '--effort', 'huge'], env)).toMatchObject({ ok: false })
    expect(parseCliArgs(['a', 'b'], env)).toMatchObject({ ok: false })
  })
})
