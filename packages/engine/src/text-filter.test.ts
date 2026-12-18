import { DataSet, pattern } from 'obscenity'
import { describe, expect, it } from 'vitest'
import { maskProfanity, sanitizeName, uniqueName } from './text-filter.ts'

describe('maskProfanity', () => {
  it('masks English profanity and keeps clean text', () => {
    expect(maskProfanity('what the fuck')).toBe('what the ****')
    expect(maskProfanity('Scunthorpe classic')).toBe('Scunthorpe classic')
  })
  it('masks German insults', () => {
    expect(maskProfanity('du Arschloch')).toBe('du *********')
    expect(maskProfanity('so ein Wichser')).toBe('so ein *******')
    expect(maskProfanity('Scheiße')).toBe('*******')
    expect(maskProfanity('Scheisse')).toBe('********')
    expect(maskProfanity('Fickt euch')).toBe('Fickt euch') // modest list, boundary anchored
    expect(maskProfanity('Hurensohn')).toBe('*********')
  })
  it('does not flag harmless German words', () => {
    expect(maskProfanity('Ficke')).toBe('Ficke')
    expect(maskProfanity('Hurentag Kaffee')).toBe('Hurentag Kaffee')
  })
  it('supports extra word lists', () => {
    const extra = new DataSet<unknown>().addPhrase((p) => p.addPattern(pattern`|zonk|`))
    expect(maskProfanity('a zonk b')).toBe('a zonk b')
    expect(maskProfanity('a zonk b', [extra])).toBe('a **** b')
    expect(maskProfanity('clean', [extra])).toBe('clean')
  })
})

describe('sanitizeName', () => {
  it('trims, collapses spaces, strips control and zero-width chars', () => {
    expect(sanitizeName('  Anna   Maria ')).toBe('Anna Maria')
    expect(sanitizeName('A\u200Bn\u0000n\u202Ea\uFEFF')).toBe('Anna')
    expect(sanitizeName('line\nbreak')).toBe('line break')
  })
  it('limits to 16 characters (code points)', () => {
    expect(sanitizeName('abcdefghijklmnopqrstuvwxyz')).toBe('abcdefghijklmnop')
    expect(sanitizeName(`${'a'.repeat(15)} bbbb`)).toBe('a'.repeat(15))
    expect(Array.from(sanitizeName('😀'.repeat(20)) as string)).toHaveLength(16)
  })
  it('masks profanity', () => {
    expect(sanitizeName('shit head')).toBe('**** head')
  })
  it('rejects empty results', () => {
    expect(sanitizeName('')).toBeNull()
    expect(sanitizeName('   ')).toBeNull()
    expect(sanitizeName('\u200B\u200C\u0007')).toBeNull()
  })
})

describe('uniqueName', () => {
  it('keeps free names', () => {
    expect(uniqueName('Anna', ['Bob'])).toBe('Anna')
  })
  it('appends counters, case-insensitive', () => {
    expect(uniqueName('Anna', ['anna'])).toBe('Anna 2')
    expect(uniqueName('Anna', ['Anna', 'Anna 2', 'Anna 3'])).toBe('Anna 4')
  })
  it('stays within 16 characters', () => {
    const long = 'abcdefghijklmnop'
    const out = uniqueName(long, [long])
    expect(out).toBe('abcdefghijklmn 2')
    expect(out.length).toBeLessThanOrEqual(16)
  })
})
