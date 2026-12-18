import { describe, expect, it, vi } from 'vitest'
import { OCR_RETRY_AFTER_MS, rememberOcrFailure } from './ocr-start.ts'

describe('rememberOcrFailure', () => {
  it('fails fast after a failed start until the retry window has passed', async () => {
    let t = 0
    const start = vi.fn(async () => {
      throw new Error('no network')
    })
    const wrapped = rememberOcrFailure(start, { now: () => t })
    await expect(wrapped()).rejects.toThrow('no network')
    t = OCR_RETRY_AFTER_MS - 60_000
    await expect(wrapped()).rejects.toThrow('no network (not retried for 1 min)')
    expect(start).toHaveBeenCalledTimes(1)
    t = OCR_RETRY_AFTER_MS
    await expect(wrapped()).rejects.toThrow('no network')
    expect(start).toHaveBeenCalledTimes(2)
  })

  it('passes a working start through and forgets an earlier failure on success', async () => {
    let t = 0
    let ok = false
    const start = vi.fn(async () => {
      if (!ok) throw new Error('down')
      return 'worker'
    })
    const wrapped = rememberOcrFailure(start, { now: () => t, retryAfterMs: 1000 })
    await expect(wrapped()).rejects.toThrow('down')
    ok = true
    t = 1000
    await expect(wrapped()).resolves.toBe('worker')
    await expect(wrapped()).resolves.toBe('worker')
    expect(start).toHaveBeenCalledTimes(3)
  })

  it('does not remember a cancelled start', async () => {
    const ac = new AbortController()
    ac.abort()
    const start = vi.fn(async () => {
      throw new Error('aborted')
    })
    const wrapped = rememberOcrFailure(start)
    await expect(wrapped(ac.signal)).rejects.toThrow('aborted')
    await expect(wrapped()).rejects.toThrow('aborted')
    expect(start).toHaveBeenCalledTimes(2)
  })
})
