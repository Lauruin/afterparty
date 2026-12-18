import { describe, expect, it } from 'vitest'
import { isClose, isMatch, normalize, normalizeVariants } from './match.ts'

describe('normalize', () => {
  it('lowercases, strips diacritics and punctuation', () => {
    expect(normalize('  Café,  Crème!! ')).toBe('cafe creme')
    expect(normalize('Straße')).toBe('strasse')
    expect(normalize('Ærø')).toBe('aero')
    expect(normalize('Œuvre')).toBe('oeuvre')
  })
  it('drops one leading article in several languages', () => {
    for (const a of [
      'The',
      'a',
      'An',
      'Der',
      'die',
      'Das',
      'ein',
      'eine',
      'einen',
      'einem',
      'le',
      'la',
      'les',
      'un',
      'une',
      'el',
      'los',
    ]) {
      expect(normalize(`${a} Haus`)).toBe('haus')
    }
    expect(normalize('The')).toBe('the')
    expect(normalize('the the cat')).toBe('the cat')
  })
  it('handles empty input', () => {
    expect(normalize('')).toBe('')
    expect(normalize('...')).toBe('')
  })
})

describe('umlaut variants', () => {
  it('returns both forms for umlauts, one otherwise', () => {
    expect(normalizeVariants('Übersetzung')).toEqual(['ubersetzung', 'uebersetzung'])
    expect(normalizeVariants('plain')).toEqual(['plain'])
    expect(normalizeVariants('Übung')).toEqual(['ubung', 'uebung'])
  })
  it('matches Übersetzung against Uebersetzung and Ubersetzung', () => {
    expect(isMatch('Uebersetzung', ['Übersetzung'])).toBe(true)
    expect(isMatch('Ubersetzung', ['Übersetzung'])).toBe(true)
    expect(isMatch('Übersetzung', ['Uebersetzung'])).toBe(true)
    expect(isMatch('Schoen', ['Schön'])).toBe(true)
    expect(isMatch('Schon', ['Schön'])).toBe(true)
    expect(isMatch('Mädchen', ['Maedchen'])).toBe(true)
    expect(isMatch('Weiß', ['Weiss'])).toBe(true)
  })
  it('does not corrupt plain ae/oe/ue words', () => {
    expect(isMatch('queen', ['quen'])).toBe(false)
  })
})

describe('isMatch', () => {
  it('exact after normalisation', () => {
    expect(isMatch('the Eiffel Tower', ['eiffel tower'])).toBe(true)
    expect(isMatch('Paris', ['Berlin', 'paris'])).toBe(true)
    expect(isMatch('Rome', ['Paris'])).toBe(false)
  })
  it('allows typos only for len >= 5, floor(len/6)', () => {
    expect(isMatch('Mitochondrion', ['Mitochondria'])).toBe(true) // len 12 -> 2
    expect(isMatch('Berlni', ['Berlin'])).toBe(false) // len 6 -> 1, swap costs 2
    expect(isMatch('Berlinn', ['Berlin'])).toBe(true)
    expect(isMatch('Pari', ['Paris'])).toBe(false) // len 5 -> 0
    expect(isMatch('Parsi', ['Paris'])).toBe(false)
  })
  it('matches without spaces', () => {
    expect(isMatch('newyork', ['New York'])).toBe(true)
    expect(isMatch('New York', ['newyork'])).toBe(true)
    expect(isMatch('well known', ['well-known'])).toBe(true)
  })
  it('never matches empty guesses', () => {
    expect(isMatch('', [''])).toBe(false)
    expect(isMatch('!!!', ['x'])).toBe(false)
    expect(isMatch('abc', [])).toBe(false)
  })
})

describe('isClose', () => {
  it('uses floor(len/3)', () => {
    expect(isClose('Berlni', ['Berlin'])).toBe(true) // 2 <= 2
    expect(isClose('Bxxxxx', ['Berlin'])).toBe(false) // 5 > 2
    expect(isClose('Mitochondrion', ['Mitochondria'])).toBe(true)
    expect(isClose('Parsi', ['Paris'])).toBe(false) // swap = 2 > floor(5/3) = 1
  })
  it('is false for hopeless guesses and empty', () => {
    expect(isClose('zzz', ['Paris'])).toBe(false)
    expect(isClose('', ['Paris'])).toBe(false)
  })
})
