import { describe, expect, it } from 'vitest'
import { parseStoredAccount } from './account-store.ts'

const token = 'a'.repeat(43)

describe('parseStoredAccount', () => {
  it('reads a stored login', () => {
    const s = parseStoredAccount(JSON.stringify({ token, account: { username: 'Ana', xp: 100 } }))
    expect(s.token).toBe(token)
    expect(s.account).toMatchObject({ username: 'Ana', level: 2 })
  })
  it('is a guest for missing, broken or incomplete data', () => {
    for (const bad of [
      null,
      '',
      'nope',
      JSON.stringify({ token }),
      JSON.stringify({ token: 'short', account: { username: 'Ana' } }),
      JSON.stringify({ account: { username: 'Ana' } }),
    ])
      expect(parseStoredAccount(bad)).toEqual({ token: null, account: null })
  })
})
