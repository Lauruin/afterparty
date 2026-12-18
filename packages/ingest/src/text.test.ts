import { describe, expect, it } from 'vitest'
import { joinLines, normaliseText } from './text.ts'

describe('text normalisation', () => {
  it('expands ligatures, removes soft hyphens and collapses whitespace', () => {
    expect(normaliseText('  ﬁrst­ly \n  ﬂow\t')).toBe('firstly flow')
  })
  it('joins hyphenated line breaks only before lower-case letters', () => {
    expect(joinLines(['gear-', 'box'])).toBe('gearbox')
    expect(joinLines(['gear­', 'box'])).toBe('gearbox')
    expect(joinLines(['pre-', 'Industrial'])).toBe('pre- Industrial')
    expect(joinLines(['one', 'two'])).toBe('one two')
  })
})
