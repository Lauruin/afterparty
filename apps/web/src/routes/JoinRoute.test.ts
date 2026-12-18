import { describe, expect, it } from 'vitest'
import { normalizeCode } from './JoinRoute.tsx'

describe('normalizeCode', () => {
  it('uppercases, strips non-letters and limits to 4', () => {
    expect(normalizeCode('ab1c d-ef')).toBe('ABCD')
    expect(normalizeCode('xy')).toBe('XY')
  })
})
