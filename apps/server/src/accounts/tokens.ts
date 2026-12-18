import { createHash, randomBytes } from 'node:crypto'
import { z } from 'zod'

/**
 * Login session tokens (T7.15, D91): 32 random bytes, base64url. The phone keeps the token, the
 * server stores only its SHA-256, so a leaked accounts file holds no usable login.
 */
export const accountTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/)

export function newAccountToken(): string {
  return randomBytes(32).toString('base64url')
}

export function hashAccountToken(token: string): string {
  return createHash('sha256').update(token).digest('base64url')
}

/** The token from `Authorization: Bearer <token>`, or null. */
export function bearerToken(header: string | undefined): string | null {
  const m = /^Bearer\s+(\S+)\s*$/i.exec(header ?? '')
  const parsed = accountTokenSchema.safeParse(m?.[1])
  return parsed.success ? parsed.data : null
}
