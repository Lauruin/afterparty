import { useCallback, useEffect, useRef, useState } from 'react'
import { isBusy, type LocalAiStatus, localAiApi } from './local-ai.ts'

const FAST_MS = 1000
const SLOW_MS = 5000

/**
 * Polls `GET /api/local-ai`: every second while a download, a server start or a test runs,
 * else every 5 s. `run` sends an action and shows its answer (the new status) at once.
 */
export function useLocalAi() {
  const [status, setStatus] = useState<LocalAiStatus | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const alive = useRef(true)

  const schedule = useCallback((next: LocalAiStatus | null, poll: () => void) => {
    if (timer.current) clearTimeout(timer.current)
    if (alive.current) timer.current = setTimeout(poll, isBusy(next) ? FAST_MS : SLOW_MS)
  }, [])

  const refresh = useCallback(async () => {
    let next: LocalAiStatus | null = null
    try {
      next = await localAiApi.status()
      if (alive.current) setStatus(next)
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
    schedule(next, () => void refresh())
  }, [schedule])

  useEffect(() => {
    alive.current = true
    void refresh()
    return () => {
      alive.current = false
      if (timer.current) clearTimeout(timer.current)
    }
  }, [refresh])

  /** Runs an action; its error is returned for the card that started it. */
  const run = useCallback(
    async (action: () => Promise<LocalAiStatus>): Promise<string | null> => {
      setPending(true)
      try {
        const next = await action()
        if (alive.current) setStatus(next)
        schedule(next, () => void refresh())
        return null
      } catch (e) {
        return e instanceof Error ? e.message : String(e)
      } finally {
        setPending(false)
      }
    },
    [refresh, schedule],
  )

  return { status, error, pending, run, refresh }
}
