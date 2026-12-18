import { describe, expect, it } from 'vitest'
import { SLUG_RE, slugFromFileName } from './slug.ts'

describe('slugFromFileName', () => {
  it('makes kebab-case slugs from deck file names', () => {
    expect(slugFromFileName('My Deck (v2).pdf')).toBe('my-deck-v2')
    expect(slugFromFileName('Zahnräder Übersicht.PPTX')).toBe('zahnrader-ubersicht')
    expect(slugFromFileName('/tmp/x/talk.pdf')).toBe('talk')
    expect(slugFromFileName('C:\\decks\\talk.pptx')).toBe('talk')
  })
  it('keeps unknown extensions as words and caps the length', () => {
    expect(slugFromFileName('notes.key')).toBe('notes-key')
    const long = slugFromFileName(`${'a'.repeat(39)} b c.pdf`)
    expect(long.length).toBeLessThanOrEqual(40)
    expect(long).toMatch(SLUG_RE)
  })
  it('falls back to "deck" and never leaves the folder', () => {
    expect(slugFromFileName('.pdf')).toBe('deck')
    expect(slugFromFileName('../../etc/passwd')).toBe('passwd')
    expect(slugFromFileName('..')).toBe('deck')
  })
})
