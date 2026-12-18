import { describe, expect, it } from 'vitest'
import { SPRITE_ID_RE } from './constants.ts'
import { slugifyName, uniqueId } from './ids.ts'

describe('slugifyName', () => {
  it('makes kebab-case ids', () => {
    expect(slugifyName('My Hero (v2)')).toBe('my-hero-v2')
    expect(slugifyName('  Crème Brûlée!! ')).toBe('creme-brulee')
    expect(slugifyName('a___b')).toBe('a-b')
  })

  it('falls back when nothing is left', () => {
    expect(slugifyName('')).toBe('sprites')
    expect(slugifyName('日本語 !!!')).toBe('sprites')
  })

  it('always matches SPRITE_ID_RE and is max 40 chars', () => {
    const long = slugifyName(`${'abc '.repeat(30)}end`)
    expect(long.length).toBeLessThanOrEqual(40)
    expect(long.endsWith('-')).toBe(false)
    for (const n of ['x', 'Hello World', long, '-', '9 lives']) {
      expect(SPRITE_ID_RE.test(slugifyName(n))).toBe(true)
    }
  })
})

describe('uniqueId', () => {
  it('returns the base when free', () => {
    expect(uniqueId('hero', [])).toBe('hero')
    expect(uniqueId('hero', ['other'])).toBe('hero')
  })

  it('appends the next free counter', () => {
    expect(uniqueId('hero', ['hero'])).toBe('hero-2')
    expect(uniqueId('hero', ['hero', 'hero-2', 'hero-3'])).toBe('hero-4')
    expect(uniqueId('hero', new Set(['hero', 'hero-2']))).toBe('hero-3')
  })

  it('keeps ids within 40 chars', () => {
    const base = 'a'.repeat(40)
    const id = uniqueId(base, [base])
    expect(id.length).toBeLessThanOrEqual(40)
    expect(id.endsWith('-2')).toBe(true)
    expect(SPRITE_ID_RE.test(id)).toBe(true)
  })

  it('slugifies a base that is not a valid id', () => {
    expect(uniqueId('My Hero', ['my-hero'])).toBe('my-hero-2')
  })
})
