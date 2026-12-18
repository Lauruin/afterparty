import { describe, expect, it } from 'vitest'
import { isHttpUrl } from './generation.ts'
import {
  initialPreset,
  looksLikeAnthropicKey,
  ONLINE_PRESETS,
  presetById,
  presetForUrl,
} from './online-presets.ts'

describe('online presets', () => {
  it('has unique ids', () => {
    const ids = ONLINE_PRESETS.map((p) => p.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('uses valid https URLs for the OpenAI-compatible hosts', () => {
    for (const p of ONLINE_PRESETS.filter((x) => x.url !== '')) {
      expect(isHttpUrl(p.url), p.id).toBe(true)
      expect(p.url.startsWith('https://'), p.id).toBe(true)
      expect(p.choice).toBe('openai')
    }
  })

  it('maps URLs back to presets, unknown ones to custom', () => {
    expect(presetForUrl('https://api.groq.com/openai/v1/')).toBe('groq')
    expect(presetForUrl('HTTPS://api.mistral.ai/v1')).toBe('mistral')
    expect(presetForUrl('http://localhost:8080/v1')).toBe('custom')
    expect(presetById('custom').url).toBe('')
  })

  it('starts on the preset in use', () => {
    expect(initialPreset({ choice: 'openai', customUrl: 'https://openrouter.ai/api/v1' })).toBe(
      'openrouter',
    )
    expect(initialPreset({ choice: 'managed', customUrl: '' })).toBe('anthropic')
  })

  it('recognises Anthropic key shape', () => {
    expect(looksLikeAnthropicKey(' sk-ant-abc')).toBe(true)
    expect(looksLikeAnthropicKey('abc')).toBe(false)
  })
})
