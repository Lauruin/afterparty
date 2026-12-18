import { describe, expect, it } from 'vitest'
import { categoryOf, parsePlan } from './map-view.ts'

describe('parsePlan', () => {
  it('keeps entries with a mode id', () => {
    expect(parsePlan('[{"modeId":"a","itemCount":3},{"x":1},null,{"modeId":"b"}]')).toEqual([
      { modeId: 'a' },
      { modeId: 'b' },
    ])
  })
  it('is empty for anything else', () => {
    expect(parsePlan('')).toEqual([])
    expect(parsePlan('{"modeId":"a"}')).toEqual([])
  })
})

describe('categoryOf', () => {
  it('knows catalogue modes only', () => {
    expect(categoryOf('pop-quiz')).toBeTruthy()
    expect(categoryOf('nope')).toBeUndefined()
  })
})
