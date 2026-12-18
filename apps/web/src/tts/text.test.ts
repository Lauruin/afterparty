import { describe, expect, it } from 'vitest'
import { cleanForSpeech, introSpeech } from './text.ts'

describe('cleanForSpeech', () => {
  it('collapses whitespace and removes markup', () => {
    expect(cleanForSpeech('  What is  **gear**\n ratio? <b>Hint</b> ')).toBe(
      'What is gear ratio? Hint',
    )
  })
  it('turns blanks into a pause but keeps snake_case words', () => {
    expect(cleanForSpeech('A bike has ____ gears')).toBe('A bike has … gears')
    expect(cleanForSpeech('use my_var here')).toBe('use my_var here')
  })
  it('returns empty for empty or markup-only input', () => {
    expect(cleanForSpeech('')).toBe('')
    expect(cleanForSpeech(' <br> ** ')).toBe('')
  })
  it('cuts long text at a word boundary with an ellipsis', () => {
    const out = cleanForSpeech('word '.repeat(200), 50)
    expect(out.endsWith('…')).toBe(true)
    expect(out.length).toBeLessThanOrEqual(51)
    expect(out).not.toMatch(/wor…$/)
  })
  it('hard-cuts a single endless word', () => {
    expect(cleanForSpeech('a'.repeat(100), 10)).toBe(`${'a'.repeat(10)}…`)
  })
})

describe('introSpeech', () => {
  it('joins title and rules as sentences', () => {
    expect(introSpeech('Pop Quiz', 'Answer fast')).toBe('Pop Quiz. Answer fast.')
  })
  it('does not double punctuation and skips empty parts', () => {
    expect(introSpeech('Fake-Out!', 'Fool them?')).toBe('Fake-Out! Fool them?')
    expect(introSpeech('Only title', '')).toBe('Only title.')
    expect(introSpeech('', '')).toBe('')
  })
})
