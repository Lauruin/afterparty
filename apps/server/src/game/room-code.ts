import { randomInt } from 'node:crypto'

/** Consonants only, so no real words appear (architecture §3). */
export const CODE_ALPHABET = 'BCDFGHJKLMNPQRSTVWXZ'
export const CODE_LENGTH = 4
export const ROOM_CODE_RE = /^[BCDFGHJKLMNPQRSTVWXZ]{4}$/

export function randomRoomCode(randomIndex: (n: number) => number = randomInt): string {
  let code = ''
  for (let i = 0; i < CODE_LENGTH; i++) code += CODE_ALPHABET[randomIndex(CODE_ALPHABET.length)]
  return code
}

/**
 * A code for which `isTaken` is false. Throws after `maxAttempts` collisions
 * (20^4 = 160 000 codes, so this only happens with a broken RNG or a full server).
 */
export function uniqueRoomCode(
  isTaken: (code: string) => boolean,
  randomIndex: (n: number) => number = randomInt,
  maxAttempts = 1000,
): string {
  for (let i = 0; i < maxAttempts; i++) {
    const code = randomRoomCode(randomIndex)
    if (!isTaken(code)) return code
  }
  throw new Error('could not find a free room code')
}
