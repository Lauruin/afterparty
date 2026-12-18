import { describe, expect, it } from 'vitest'
import { lastAwardIn, parseAccountView } from './view.ts'

describe('parseAccountView', () => {
  it('reads a server answer and derives the level', () => {
    const v = parseAccountView({
      username: 'Ana',
      xp: 650,
      level: 99,
      look: { color: '#E69F00', accessory: 'cap' },
      last: { room: 'ABCD:1', xpBefore: 500, gained: 150 },
      createdAt: '2026-12-17T10:00:00.000Z',
      password: 'never used',
    })
    expect(v).toEqual({
      username: 'Ana',
      xp: 650,
      level: 4,
      look: { color: '#E69F00', accessory: 'cap' },
      last: { room: 'ABCD:1', xpBefore: 500, gained: 150 },
      createdAt: '2026-12-17T10:00:00.000Z',
    })
  })
  it('drops unknown looks and broken awards, refuses non-accounts', () => {
    const v = parseAccountView({
      username: 'Bo',
      xp: -3,
      look: { color: 'red' },
      last: { room: 1 },
    })
    expect(v).toMatchObject({ xp: 0, level: 1, look: null, last: null })
    for (const bad of [null, 'x', [], {}, { username: '' }])
      expect(parseAccountView(bad)).toBeNull()
  })
})

describe('lastAwardIn', () => {
  const account = parseAccountView({
    username: 'Cy',
    xp: 100,
    last: { room: 'ABCD:2', xpBefore: 0, gained: 100 },
  })
  it('returns the award of this room only', () => {
    expect(lastAwardIn(account, 'ABCD')).toEqual({ key: 'ABCD:2', xpBefore: 0, gained: 100 })
    expect(lastAwardIn(account, 'ABC')).toBeNull()
    expect(lastAwardIn(account, 'WXYZ')).toBeNull()
    expect(lastAwardIn(null, 'ABCD')).toBeNull()
  })
})
