import { describe, expect, it } from 'vitest'
import { backoffMs, errorDetail, isRetryableStatus } from './http.ts'
import { scrubSecrets } from './scrub.ts'

describe('http helpers', () => {
  it('retries rate limits, timeouts and server errors only', () => {
    expect([408, 429, 500, 503, 529].every(isRetryableStatus)).toBe(true)
    expect([400, 401, 403, 404, 422].some(isRetryableStatus)).toBe(false)
  })

  it('honours Retry-After and otherwise backs off exponentially with a cap', () => {
    expect(backoffMs(0, 1000, '3')).toBe(3000)
    expect(backoffMs(0, 1000, '999')).toBe(60_000)
    const d0 = backoffMs(0, 1000, null)
    const d2 = backoffMs(2, 1000, null)
    expect(d0).toBeGreaterThanOrEqual(1000)
    expect(d0).toBeLessThan(1250)
    expect(d2).toBeGreaterThanOrEqual(4000)
    expect(backoffMs(20, 1000, null)).toBe(60_000)
  })

  it('reads error messages of every server shape', () => {
    expect(errorDetail('{"type":"error","error":{"type":"x","message":"anthropic"}}')).toBe(
      'anthropic',
    )
    expect(errorDetail('{"error":{"code":400,"message":"llama"}}')).toBe('llama')
    expect(errorDetail('{"error":"ollama"}')).toBe('ollama')
    expect(errorDetail('<html>bad gateway</html>')).toBe('<html>bad gateway</html>')
  })
})

describe('scrubSecrets', () => {
  it('removes given secrets and anything that looks like a key', () => {
    const out = scrubSecrets(
      'key my-custom-secret-value, sk-ant-api03-abcdefghijk, Bearer tok_123, "x-api-key": "abc"',
      ['my-custom-secret-value'],
    )
    expect(out).not.toMatch(/my-custom|abcdefghijk|tok_123|"abc"/)
  })

  it('ignores short or missing secrets', () => {
    expect(scrubSecrets('a b c', [undefined, 'a'])).toBe('a b c')
  })
})
