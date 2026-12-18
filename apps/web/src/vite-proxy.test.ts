import { describe, expect, it } from 'vitest'
import { ROOM_SOCKET } from '../vite.config.ts'

describe('dev proxy room socket pattern (D58)', () => {
  const re = new RegExp(ROOM_SOCKET)
  it('matches the room socket with and without a query string', () => {
    expect(re.test('/Xk3jL9aQ/ABCD?reconnectionToken=abc&skipHandshake=1')).toBe(true)
    expect(re.test('/Xk3jL9aQ/ABCD')).toBe(true)
  })
  it('does not catch SPA routes', () => {
    expect(re.test('/play/ABCD')).toBe(false)
    expect(re.test('/host/ABCD?x=1')).toBe(false)
    expect(re.test('/remote/ABCD')).toBe(false)
  })
})
