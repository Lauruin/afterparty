import { describe, expect, it } from 'vitest'
import { CODE_ALPHABET, ROOM_CODE_RE, randomRoomCode, uniqueRoomCode } from './room-code.ts'

describe('room codes', () => {
  it('are 4 consonants', () => {
    expect(CODE_ALPHABET).toMatch(/^[^AEIOUY]+$/)
    for (let i = 0; i < 200; i++) expect(randomRoomCode()).toMatch(ROOM_CODE_RE)
  })

  it('skip codes that are taken', () => {
    // deterministic index sequence: first code BBBB (taken), then CCCC
    const seq = [0, 0, 0, 0, 1, 1, 1, 1]
    let i = 0
    const code = uniqueRoomCode(
      (c) => c === 'BBBB',
      () => seq[i++] ?? 0,
    )
    expect(code).toBe('CCCC')
  })

  it('give up after too many collisions', () => {
    expect(() =>
      uniqueRoomCode(
        () => true,
        () => 0,
        5,
      ),
    ).toThrow(/free room code/)
  })
})
