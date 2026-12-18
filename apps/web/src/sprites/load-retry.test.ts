import { describe, expect, it } from 'vitest'
import { isRetryable, MAX_RETRY_MS, retryDelayMs } from './load-retry.ts'

describe('retryDelayMs', () => {
  it('backs off and then stays at the cap forever', () => {
    expect([0, 1, 2, 3].map(retryDelayMs)).toEqual([1000, 2000, 4000, 8000])
    expect(retryDelayMs(4)).toBe(MAX_RETRY_MS)
    expect(retryDelayMs(500)).toBe(MAX_RETRY_MS)
  })
})

describe('isRetryable', () => {
  it('does not retry a pack that is gone or invalid', () => {
    for (const status of [400, 404, 422]) expect(isRetryable({ status })).toBe(false)
  })
  it('retries network errors, server errors and unknown errors', () => {
    for (const status of [0, 500, 503, 429]) expect(isRetryable({ status })).toBe(true)
    expect(isRetryable(new Error('decode failed'))).toBe(true)
    expect(isRetryable(null)).toBe(true)
  })
})
