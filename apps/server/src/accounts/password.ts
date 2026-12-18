import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'

/**
 * Account passwords (T7.15, D91): scrypt with a random per-user salt. The parameters are stored
 * with every hash, so they can be raised later and an exported account (which carries its hash)
 * still verifies on another server.
 */

export interface ScryptParams {
  /** CPU/memory cost (a power of two). */
  N: number
  /** Block size. */
  r: number
  /** Parallelisation. */
  p: number
  /** Derived key length in bytes. */
  keyLen: number
}

/** About 32 MiB and 50-100 ms per hash on a laptop: slow for guessing, fine for a login. */
export const DEFAULT_SCRYPT: ScryptParams = { N: 2 ** 15, r: 8, p: 1, keyLen: 32 }

const base64 = (min: number, max: number) =>
  z
    .string()
    .min(min)
    .max(max)
    .regex(/^[A-Za-z0-9+/]+={0,2}$/)

/** Memory (128 * N * r bytes) and CPU (N * r * p) of one check; never above the default's. */
const MAX_MEMORY = DEFAULT_SCRYPT.N * DEFAULT_SCRYPT.r
const MAX_WORK = MAX_MEMORY * DEFAULT_SCRYPT.p

/**
 * A stored hash. The bounds also apply to imported files, which anyone can send without logging
 * in: a hash may cost at most as much as the default, so a crafted file cannot make one check
 * take more memory or time than a normal login. Raise DEFAULT_SCRYPT and the cap moves with it.
 */
export const passwordHashSchema = z
  .strictObject({
    algo: z.literal('scrypt'),
    N: z
      .int()
      .min(2 ** 14)
      .max(DEFAULT_SCRYPT.N)
      .refine((n) => (n & (n - 1)) === 0, 'N must be a power of two'),
    r: z.int().min(8).max(16),
    p: z.int().min(1).max(4),
    keyLen: z.int().min(16).max(64),
    salt: base64(16, 64),
    hash: base64(16, 100),
  })
  .refine((h) => h.N * h.r <= MAX_MEMORY && h.N * h.r * h.p <= MAX_WORK, 'scrypt cost too high')
export type PasswordHash = z.infer<typeof passwordHashSchema>

function derive(password: string, salt: Buffer, params: ScryptParams): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(
      password.normalize('NFC'),
      salt,
      params.keyLen,
      // maxmem must exceed 128 * N * r (Node refuses otherwise).
      { N: params.N, r: params.r, p: params.p, maxmem: 256 * params.N * params.r },
      (err, key) => (err ? reject(err) : resolve(key)),
    )
  })
}

export async function hashPassword(
  password: string,
  params: ScryptParams = DEFAULT_SCRYPT,
): Promise<PasswordHash> {
  const salt = randomBytes(16)
  const key = await derive(password, salt, params)
  return {
    algo: 'scrypt',
    ...params,
    salt: salt.toString('base64'),
    hash: key.toString('base64'),
  }
}

/** Constant-time check of `password` against a stored hash. False for a malformed hash. */
export async function verifyPassword(password: string, stored: PasswordHash): Promise<boolean> {
  const parsed = passwordHashSchema.safeParse(stored)
  if (!parsed.success) return false
  const { N, r, p, keyLen } = parsed.data
  const expected = Buffer.from(parsed.data.hash, 'base64')
  if (expected.length !== keyLen) return false
  const key = await derive(password, Buffer.from(parsed.data.salt, 'base64'), { N, r, p, keyLen })
  return timingSafeEqual(key, expected)
}

let dummy: Promise<PasswordHash> | null = null

/**
 * Spends the same time as a real check, for logins with an unknown username, so the answer time
 * does not tell whether a name exists.
 */
export async function verifyAgainstDummy(password: string): Promise<false> {
  dummy ??= hashPassword('afterparty-dummy-password')
  await verifyPassword(password, await dummy)
  return false
}
