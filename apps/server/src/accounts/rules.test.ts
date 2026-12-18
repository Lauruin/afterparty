import { describe, expect, it } from 'vitest'
import { parseUsername, passwordProblem, usernameKey } from './rules.ts'

describe('parseUsername', () => {
  it('accepts normal names and collapses spaces', () => {
    expect(parseUsername('  Ana  Lena ')).toEqual({ name: 'Ana Lena', key: 'ana lena' })
    expect(parseUsername('Jörg_99')?.key).toBe('jörg_99')
  })
  it('makes names unique case-insensitively', () => {
    expect(parseUsername('ANA')?.key).toBe(parseUsername('ana')?.key)
    expect(usernameKey('Ｆｕｌｌ')).toBe('full')
  })
  it('refuses empty, too short, too long, rude and invisible names', () => {
    for (const bad of ['', '   ', 'A', 'x'.repeat(17), 'shit', 'An​na'])
      expect(parseUsername(bad), JSON.stringify(bad)).toBeNull()
  })
})

describe('passwordProblem', () => {
  it('needs 8 to 200 characters', () => {
    expect(passwordProblem('1234567')).toBe('password-short')
    expect(passwordProblem('12345678')).toBeNull()
    expect(passwordProblem('x'.repeat(201))).toBe('password-long')
  })
})
