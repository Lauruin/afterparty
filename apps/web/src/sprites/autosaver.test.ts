import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createAutosaver, type SaveStatus } from './autosaver.ts'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

function setup(put: (v: number) => Promise<void>) {
  const statuses: SaveStatus[] = []
  const saved: [number, boolean][] = []
  const saver = createAutosaver<number>({
    delayMs: 600,
    retryMs: [1000, 2000],
    put,
    onStatus: (s) => statuses.push(s),
    onSaved: (v, pending) => saved.push([v, pending]),
  })
  return { saver, statuses, saved }
}

describe('createAutosaver', () => {
  it('waits for a quiet period and sends only the latest value', async () => {
    const put = vi.fn(async () => {})
    const { saver, statuses } = setup(put)
    saver.change(() => 1)
    await vi.advanceTimersByTimeAsync(400)
    saver.change(() => 2)
    await vi.advanceTimersByTimeAsync(400)
    expect(put).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(300)
    expect(put).toHaveBeenCalledTimes(1)
    expect(put).toHaveBeenCalledWith(2)
    expect(statuses.at(-1)).toBe('saved')
    expect(saver.hasPending()).toBe(false)
  })

  it('does not build the value before the request goes out', async () => {
    const build = vi.fn(() => 1)
    const { saver } = setup(async () => {})
    saver.change(build)
    saver.change(build)
    expect(build).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(700)
    expect(build).toHaveBeenCalledTimes(1)
  })

  it('saves a change made during a request afterwards, one request at a time', async () => {
    let release: () => void = () => {}
    const put = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          release = resolve
        }),
    )
    const { saver, saved } = setup(put)
    saver.change(() => 1)
    await vi.advanceTimersByTimeAsync(700)
    saver.change(() => 2)
    await vi.advanceTimersByTimeAsync(2000)
    expect(put).toHaveBeenCalledTimes(1)
    release()
    await vi.advanceTimersByTimeAsync(700)
    expect(put).toHaveBeenCalledTimes(2)
    expect(saved[0]).toEqual([1, true])
  })

  it('retries after a failure with backoff and keeps the value', async () => {
    const put = vi
      .fn<(v: number) => Promise<void>>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue(undefined)
    const { saver, statuses } = setup(put)
    saver.change(() => 7)
    await vi.advanceTimersByTimeAsync(700)
    expect(statuses.at(-1)).toBe('error')
    expect(saver.hasPending()).toBe(true)
    await vi.advanceTimersByTimeAsync(1000)
    expect(put).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(2000)
    expect(put).toHaveBeenCalledTimes(3)
    expect(put).toHaveBeenLastCalledWith(7)
    expect(statuses.at(-1)).toBe('saved')
  })

  it('a newer change replaces the failed value', async () => {
    const put = vi
      .fn<(v: number) => Promise<void>>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue(undefined)
    const { saver } = setup(put)
    saver.change(() => 1)
    await vi.advanceTimersByTimeAsync(700)
    saver.change(() => 2)
    await vi.advanceTimersByTimeAsync(1500)
    expect(put).toHaveBeenLastCalledWith(2)
  })

  it('retry() sends immediately', async () => {
    const put = vi
      .fn<(v: number) => Promise<void>>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue(undefined)
    const { saver, statuses } = setup(put)
    saver.change(() => 3)
    await vi.advanceTimersByTimeAsync(700)
    saver.retry()
    await vi.advanceTimersByTimeAsync(0)
    expect(put).toHaveBeenCalledTimes(2)
    expect(statuses.at(-1)).toBe('saved')
  })

  it('flush() saves right away and stops after a failure', async () => {
    const put = vi.fn(async () => {})
    const { saver } = setup(put)
    saver.change(() => 5)
    await saver.flush()
    expect(put).toHaveBeenCalledWith(5)
    const failing = vi.fn(async () => {
      throw new Error('x')
    })
    const second = setup(failing)
    second.saver.change(() => 6)
    await second.saver.flush()
    expect(failing).toHaveBeenCalledTimes(1)
    await second.saver.dispose()
  })

  it('peek() builds the waiting value without sending it', () => {
    const put = vi.fn(async () => {})
    const { saver } = setup(put)
    expect(saver.peek()).toBeNull()
    saver.change(() => 9)
    expect(saver.peek()).toBe(9)
    expect(put).not.toHaveBeenCalled()
  })

  it('dispose() stops pending timers', async () => {
    const put = vi.fn(async () => {})
    const { saver } = setup(put)
    saver.change(() => 1)
    await saver.dispose()
    await vi.advanceTimersByTimeAsync(5000)
    expect(put).not.toHaveBeenCalled()
  })
})
