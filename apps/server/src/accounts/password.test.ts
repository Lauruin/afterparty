import { describe, expect, it } from 'vitest'
import {
  DEFAULT_SCRYPT,
  hashPassword,
  passwordHashSchema,
  verifyAgainstDummy,
  verifyPassword,
} from './password.ts'

describe('password hashing', () => {
  it('stores scrypt parameters, salt and hash, never the password', async () => {
    const h = await hashPassword('correct horse')
    expect(passwordHashSchema.safeParse(h).success).toBe(true)
    expect(h).toMatchObject({ algo: 'scrypt', ...DEFAULT_SCRYPT })
    expect(JSON.stringify(h)).not.toContain('correct horse')
  })

  it('uses a new salt per hash', async () => {
    const [a, b] = await Promise.all([hashPassword('same pass'), hashPassword('same pass')])
    expect(a.salt).not.toBe(b.salt)
    expect(a.hash).not.toBe(b.hash)
  })

  it('verifies the right password and rejects others', async () => {
    const h = await hashPassword('Pässwort 123')
    expect(await verifyPassword('Pässwort 123', h)).toBe(true)
    // NFC and NFD spellings of the same text are the same password.
    expect(await verifyPassword('Pässwort 123'.normalize('NFD'), h)).toBe(true)
    expect(await verifyPassword('pässwort 123', h)).toBe(false)
    expect(await verifyPassword('', h)).toBe(false)
  })

  it('verifies with the parameters stored in the hash', async () => {
    const h = await hashPassword('other params', { N: 2 ** 14, r: 8, p: 1, keyLen: 48 })
    expect(h.N).toBe(2 ** 14)
    expect(await verifyPassword('other params', h)).toBe(true)
  })

  it('rejects malformed or out-of-bounds hashes without throwing', async () => {
    const h = await hashPassword('secret pass')
    expect(await verifyPassword('secret pass', { ...h, N: 2 ** 20 })).toBe(false)
    expect(await verifyPassword('secret pass', { ...h, N: 3 * 2 ** 14 })).toBe(false)
    expect(await verifyPassword('secret pass', { ...h, hash: 'AAAA' })).toBe(false)
    expect(await verifyPassword('secret pass', { ...h, keyLen: 64 })).toBe(false)
  })

  it('caps the cost of a stored or imported hash at the default (no memory or CPU bombs)', async () => {
    const h = await hashPassword('secret pass')
    const parses = (over: Partial<typeof h>) =>
      passwordHashSchema.safeParse({ ...h, ...over }).success
    expect(parses({})).toBe(true)
    expect(parses({ N: 2 ** 14, r: 16 })).toBe(true)
    expect(parses({ N: 2 ** 14, r: 8, p: 2 })).toBe(true)
    expect(parses({ N: 2 ** 16 })).toBe(false)
    expect(parses({ N: 2 ** 15, r: 16 })).toBe(false)
    expect(parses({ N: 2 ** 15, p: 4 })).toBe(false)
    expect(parses({ N: 2 ** 14, r: 16, p: 4 })).toBe(false)
  })

  it('answers false for the dummy check', async () => {
    expect(await verifyAgainstDummy('anything')).toBe(false)
  })
})
