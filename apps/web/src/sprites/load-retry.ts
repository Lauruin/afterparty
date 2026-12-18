/** Longest wait between two attempts to load the session's sprite pack. */
export const MAX_RETRY_MS = 10_000

/** Backoff before attempt `attempt` + 1 (0-based): 1 s, 2 s, 4 s, 8 s, then 10 s forever. */
export function retryDelayMs(attempt: number): number {
  return Math.min(MAX_RETRY_MS, 1000 * 2 ** attempt)
}

/**
 * Whether loading the pack could work later. A missing pack (404), a rejected id (400) or an
 * invalid payload (422) will not change by asking again; network errors (status 0), 5xx and
 * decode failures may.
 */
export function isRetryable(error: unknown): boolean {
  const status = (error as { status?: unknown } | null)?.status
  if (typeof status !== 'number') return true
  return !(status === 400 || status === 404 || status === 422)
}
