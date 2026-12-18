/** Error codes the account API answers with (server `accounts/routes.ts`). */
const KNOWN = new Set([
  'wrong-credentials',
  'wrong-password',
  'username-invalid',
  'username-taken',
  'password-short',
  'password-long',
  'rate-limited',
  'not-logged-in',
  'invalid-file',
  'file-too-large',
  'offline',
])

/** A failed account request: `code` is one of the codes above or 'other'. */
export class AccountError extends Error {
  constructor(readonly code: string) {
    super(code)
  }
}

/** Maps an HTTP status + `{error}` body to an error code. */
export function errorCode(status: number, body: unknown): string {
  if (status === 413) return 'file-too-large'
  const error =
    typeof body === 'object' && body !== null ? (body as { error?: unknown }).error : undefined
  return typeof error === 'string' && KNOWN.has(error) ? error : 'other'
}

/** i18n key of an error (`account.error.<code>`). */
export function errorKey(error: unknown): string {
  const code = error instanceof AccountError ? error.code : 'offline'
  return `account.error.${KNOWN.has(code) ? code : 'other'}`
}

export const ERROR_CODES = [...KNOWN, 'other']
