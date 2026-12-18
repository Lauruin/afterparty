import { describe, expect, it } from 'vitest'
import { describeTest, type OnlineTestResult } from './online-test.ts'

const base: OnlineTestResult = {
  reachable: true,
  models: [],
  listError: null,
  text: null,
  image: null,
}
const keys = (r: OnlineTestResult) => describeTest(r).map((l) => l.key)

describe('describeTest', () => {
  it('reports an auth error first', () => {
    expect(
      keys({ ...base, reachable: true, listError: { code: 'auth', message: 'HTTP 401' } }),
    ).toEqual(['auth'])
  })

  it('reports unreachable hosts', () => {
    expect(keys({ ...base, reachable: false })).toEqual(['unreachable'])
  })

  it('asks for a model when only the list was tested', () => {
    expect(keys({ ...base, models: ['a', 'b'] })).toEqual(['reachable', 'models', 'pickModel'])
  })

  it('reports text and image results', () => {
    const r: OnlineTestResult = {
      ...base,
      models: ['a'],
      text: { ok: true, ms: 1500 },
      image: { state: 'yes', error: null },
    }
    expect(keys(r)).toEqual(['reachable', 'models', 'textOk', 'imageYes'])
    expect(describeTest(r)[2]?.values).toEqual({ seconds: '1.5' })
    expect(keys({ ...r, image: { state: 'no', error: null } }).at(-1)).toBe('imageNo')
    expect(keys({ ...r, text: { ok: false, error: { code: 'http', message: 'x' } } }).at(-1)).toBe(
      'textFailed',
    )
  })
})
