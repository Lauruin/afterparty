import { describe, expect, it } from 'vitest'
import { cleanEntry, dedupeEntries } from './text-input.ts'

describe('cleanEntry', () => {
  it('trims, collapses spaces and strips invisibles', () => {
    expect(cleanEntry('  a​  big \n cog ', 40)?.text).toBe('a big cog')
  })
  it('cuts to the maximum length by code points', () => {
    expect(cleanEntry('😀😀😀😀', 2)?.text).toBe('😀😀')
    expect(cleanEntry('abcdef', 3)?.text).toBe('abc')
  })
  it('masks profanity instead of blocking', () => {
    const r = cleanEntry('what the fuck', 40)
    expect(r?.text).not.toContain('fuck')
    expect(r?.masked).toBe(true)
  })
  it('rejects empty and non-string input, keeps symbol-only entries', () => {
    expect(cleanEntry('   ', 40)).toBeNull()
    expect(cleanEntry('!!!', 40)?.key).toBe('!!!')
    expect(cleanEntry(42, 40)).toBeNull()
  })
  it('dedupe key ignores case, accents and articles', () => {
    expect(cleanEntry('The Übersetzung!', 40)?.key).toBe(cleanEntry('ubersetzung', 40)?.key)
  })
})

describe('dedupeEntries', () => {
  it('merges same keys and keeps all authors', () => {
    const out = dedupeEntries([
      { key: 'x', text: 'X', author: 'a' },
      { key: 'y', text: 'Y', author: 'b' },
      { key: 'x', text: 'x!', author: 'c' },
    ])
    expect(out).toEqual([
      { key: 'x', text: 'X', authors: ['a', 'c'] },
      { key: 'y', text: 'Y', authors: ['b'] },
    ])
  })
})
