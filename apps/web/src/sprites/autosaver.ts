export type SaveStatus = 'saved' | 'pending' | 'saving' | 'error'

export type AutosaverOptions<T> = {
  /** Quiet time after the last change before the request goes out. */
  delayMs?: number
  /** Waits before the 1st, 2nd, ... retry of a failed save (the last value repeats). */
  retryMs?: readonly number[]
  put: (value: T) => Promise<void>
  onStatus: (status: SaveStatus, error?: unknown) => void
  /** A save went through; `pending` tells whether newer changes are still waiting. */
  onSaved?: (value: T, pending: boolean) => void
}

export type Autosaver<T> = {
  /** Register a change. `build` runs lazily right before the request (encoding is not free). */
  change: (build: () => T) => void
  /** Save what is waiting now and resolve when nothing is pending or a save failed. */
  flush: () => Promise<void>
  /** Retry a failed save immediately. */
  retry: () => void
  hasPending: () => boolean
  /** Build the waiting value without sending it (page hide, draft). */
  peek: () => T | null
  dispose: (opts?: { flush?: boolean }) => Promise<void>
}

/** Debounced, serial, retrying save queue. Pure scheduling logic, no DOM and no fetch. */
export function createAutosaver<T>(opts: AutosaverOptions<T>): Autosaver<T> {
  const delayMs = opts.delayMs ?? 600
  const retryMs = opts.retryMs ?? [2000, 4000, 8000, 16000]
  let latest: (() => T) | null = null
  let timer: ReturnType<typeof setTimeout> | null = null
  let inflight: Promise<boolean> | null = null
  let failures = 0
  let disposed = false

  const clearTimer = () => {
    if (timer !== null) clearTimeout(timer)
    timer = null
  }
  const schedule = (ms: number) => {
    clearTimer()
    if (disposed) return
    timer = setTimeout(() => {
      timer = null
      void run()
    }, ms)
  }

  /** One request for the latest value. Resolves true when it succeeded. */
  function run(): Promise<boolean> {
    if (inflight) return inflight
    clearTimer()
    const build = latest
    if (!build) return Promise.resolve(true)
    latest = null
    const value = build()
    opts.onStatus('saving')
    inflight = Promise.resolve()
      .then(() => opts.put(value))
      .then(() => {
        failures = 0
        opts.onSaved?.(value, latest !== null)
        if (latest !== null) {
          opts.onStatus('pending')
          schedule(delayMs)
        } else opts.onStatus('saved')
        return true
      })
      .catch((error: unknown) => {
        // Keep the failed value unless something newer arrived meanwhile.
        if (latest === null) latest = () => value
        const wait = retryMs[Math.min(failures, retryMs.length - 1)] ?? 2000
        failures++
        opts.onStatus('error', error)
        schedule(wait)
        return false
      })
      .finally(() => {
        inflight = null
      })
    return inflight
  }

  async function flush(): Promise<void> {
    clearTimer()
    if (inflight) await inflight
    while (latest) {
      if (!(await run())) return
    }
  }

  return {
    change(build) {
      latest = build
      opts.onStatus('pending')
      // While a request is out, its `then` schedules the follow-up save.
      if (!inflight) schedule(failures > 0 ? Math.max(delayMs, 1000) : delayMs)
    },
    flush,
    retry() {
      failures = 0
      clearTimer()
      void run()
    },
    hasPending: () => latest !== null || inflight !== null,
    peek: () => (latest ? latest() : null),
    async dispose(o) {
      if (o?.flush) await flush()
      disposed = true
      clearTimer()
    },
  }
}
