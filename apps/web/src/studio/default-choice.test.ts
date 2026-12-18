import { describe, expect, it } from 'vitest'
import { choiceHint, DEFAULT_CHOICES } from './default-choice.ts'
import { defaultGenSettings } from './generation.ts'

describe('choiceHint', () => {
  const base = defaultGenSettings()

  it('orders the defaults local first', () => {
    expect(DEFAULT_CHOICES).toEqual(['managed', 'ollama', 'anthropic', 'openai'])
  })

  it('follows the local model manager', () => {
    expect(choiceHint(base, 'managed', null)).toBe('localChecking')
    expect(choiceHint(base, 'managed', 'noActive')).toBe('noActive')
    expect(choiceHint(base, 'managed', 'ready')).toBe('ready')
  })

  it('asks for the Anthropic key', () => {
    expect(choiceHint(base, 'anthropic', null)).toBe('keyMissing')
    expect(choiceHint({ ...base, anthropicKey: 'sk-ant-12345' }, 'anthropic', null)).toBe('ready')
  })

  it('checks URL and model of server choices', () => {
    expect(choiceHint({ ...base, customUrl: 'nope' }, 'openai', null)).toBe('urlInvalid')
    expect(choiceHint(base, 'openai', null)).toBe('modelMissing')
    expect(choiceHint({ ...base, customModel: 'gpt-x' }, 'openai', null)).toBe('ready')
    expect(choiceHint({ ...base, ollamaModel: 'qwen3-vl:8b' }, 'ollama', null)).toBe('ready')
  })

  it('needs an engine id for saved engines', () => {
    expect(choiceHint(base, 'engine', null)).toBe('engineMissing')
    expect(choiceHint({ ...base, engineId: 'abcdef012345' }, 'engine', null)).toBe('ready')
  })

  it('knows when the saved engine was deleted', () => {
    const s = { ...base, engineId: 'abcdef012345' }
    expect(choiceHint(s, 'engine', null, ['abcdef012345'])).toBe('ready')
    expect(choiceHint(s, 'engine', null, ['0123456789ab'])).toBe('engineMissing')
    expect(choiceHint(s, 'engine', null, [])).toBe('engineMissing')
  })
})
