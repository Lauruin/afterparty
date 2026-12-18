import { describe, expect, it } from 'vitest'
import { accountTokenSchema, bearerToken, hashAccountToken, newAccountToken } from './tokens.ts'

describe('account tokens', () => {
  it('are random and match the schema', () => {
    const a = newAccountToken()
    expect(accountTokenSchema.safeParse(a).success).toBe(true)
    expect(newAccountToken()).not.toBe(a)
  })
  it('are stored as a hash that differs from the token', () => {
    const t = newAccountToken()
    expect(hashAccountToken(t)).not.toBe(t)
    expect(hashAccountToken(t)).toBe(hashAccountToken(t))
  })
  it('are read from a Bearer header only', () => {
    const t = newAccountToken()
    expect(bearerToken(`Bearer ${t}`)).toBe(t)
    expect(bearerToken(`bearer ${t} `)).toBe(t)
    expect(bearerToken(`Basic ${t}`)).toBeNull()
    expect(bearerToken('Bearer short')).toBeNull()
    expect(bearerToken(undefined)).toBeNull()
  })
})
