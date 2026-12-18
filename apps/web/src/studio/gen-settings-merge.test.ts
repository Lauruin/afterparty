import { describe, expect, it } from 'vitest'
import { mergeStoredSettings } from './gen-settings-merge.ts'
import { defaultGenSettings, parseGenSettings } from './generation.ts'

const settings = (p: Partial<ReturnType<typeof defaultGenSettings>>) => ({
  ...defaultGenSettings(),
  ...p,
})

describe('mergeStoredSettings', () => {
  it('keeps unknown stored fields', () => {
    const raw = JSON.stringify({ choice: 'anthropic', futureField: { a: 1 } })
    const out = JSON.parse(mergeStoredSettings(raw, settings({ choice: 'openai' })))
    expect(out.futureField).toEqual({ a: 1 })
    expect(out.choice).toBe('openai')
  })

  it('writes keys only with remember on, and drops old stored keys otherwise', () => {
    const raw = JSON.stringify({ remember: true, anthropicKey: 'sk-ant-old-key' })
    const off = mergeStoredSettings(raw, settings({ remember: false, anthropicKey: 'sk-ant-new' }))
    expect(off).not.toContain('sk-ant')
    const on = mergeStoredSettings(null, settings({ remember: true, anthropicKey: 'sk-ant-new1' }))
    expect(parseGenSettings(on).anthropicKey).toBe('sk-ant-new1')
  })

  it('survives null and broken JSON', () => {
    expect(JSON.parse(mergeStoredSettings(null, settings({})))).toMatchObject({
      choice: 'anthropic',
    })
    expect(JSON.parse(mergeStoredSettings('{nope', settings({})))).toMatchObject({
      choice: 'anthropic',
    })
    expect(JSON.parse(mergeStoredSettings('[1]', settings({})))).toMatchObject({
      choice: 'anthropic',
    })
  })
})
