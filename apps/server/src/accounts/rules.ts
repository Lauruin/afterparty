import { MAX_NAME_LENGTH, sanitizeName } from '@afterparty/engine'

/** Account input rules (T7.15, D91). Error codes go to the client as `{error}`. */

export const USERNAME_MIN = 2
export const PASSWORD_MIN = 8
/** Upper bound so one login cannot feed megabytes into scrypt. */
export const PASSWORD_MAX = 200

export type Username = { name: string; key: string }

/** The same text filter as player names; the key is what makes names unique (case-insensitive). */
export function usernameKey(name: string): string {
  return name.normalize('NFKC').toLocaleLowerCase()
}

/**
 * A valid username or null. It goes through the player-name filter and must come out unchanged
 * apart from surrounding and repeated spaces: no cut, no masked word, no invisible characters.
 */
export function parseUsername(raw: string): Username | null {
  const typed = raw.replace(/\s+/gu, ' ').trim()
  const name = sanitizeName(typed)
  if (name === null || name !== typed) return null
  const length = Array.from(name).length
  if (length < USERNAME_MIN || length > MAX_NAME_LENGTH) return null
  return { name, key: usernameKey(name) }
}

export type PasswordProblem = 'password-short' | 'password-long'

export function passwordProblem(password: string): PasswordProblem | null {
  const length = Array.from(password).length
  if (length < PASSWORD_MIN) return 'password-short'
  if (length > PASSWORD_MAX) return 'password-long'
  return null
}
