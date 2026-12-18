/**
 * Remembers a failed OCR start for a while (D90). Without network the one-time language data
 * download times out after 120 s; without this every upload with one near-empty slide (a
 * "Questions?" end slide) would wait that long again. A cancelled start is not a failure.
 */
export const OCR_RETRY_AFTER_MS = 10 * 60_000

export function rememberOcrFailure<T>(
  start: (signal?: AbortSignal) => Promise<T>,
  opts: { retryAfterMs?: number; now?: () => number } = {},
): (signal?: AbortSignal) => Promise<T> {
  const retryAfter = opts.retryAfterMs ?? OCR_RETRY_AFTER_MS
  const now = opts.now ?? Date.now
  let failed: { at: number; message: string } | null = null
  return async (signal) => {
    if (failed && now() - failed.at < retryAfter) {
      const min = Math.max(1, Math.ceil((retryAfter - (now() - failed.at)) / 60_000))
      throw new Error(`${failed.message} (not retried for ${min} min)`)
    }
    try {
      const out = await start(signal)
      failed = null
      return out
    } catch (e) {
      if (!signal?.aborted) {
        failed = { at: now(), message: e instanceof Error ? e.message : String(e) }
      }
      throw e
    }
  }
}
