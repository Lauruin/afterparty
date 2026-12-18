import { describe, expect, it } from 'vitest'
import { faceUrl } from './faces.ts'

describe('faceUrl', () => {
  it('is null without a drawing', () => {
    expect(faceUrl('ABCD', { id: 'p1' })).toBeNull()
    expect(faceUrl('ABCD', { id: 'p1', drawn: 0, drawnKind: 'face' })).toBeNull()
  })
  it('carries the version and the kind', () => {
    expect(faceUrl('ABCD', { id: 'p1', drawn: 3, drawnKind: 'body' })).toEqual({
      url: '/api/rooms/ABCD/faces/p1.svg?v=3',
      kind: 'body',
    })
  })
  it('falls back to a face for a missing or unknown kind', () => {
    expect(faceUrl('ABCD', { id: 'p1', drawn: 1 })?.kind).toBe('face')
    expect(faceUrl('ABCD', { id: 'p1', drawn: 1, drawnKind: 'cat' })?.kind).toBe('face')
  })
  it('escapes the code and the id', () => {
    expect(faceUrl('A B', { id: 'x/y', drawn: 1 })?.url).toContain('/rooms/A%20B/faces/x%2Fy.svg')
  })
})
