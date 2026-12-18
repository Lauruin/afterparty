import { useCallback, useEffect, useRef, useState } from 'react'
import { isActiveJob, type JobView } from './generation.ts'
import { fetchGeneration, type GenerationState } from './generation-api.ts'

const FAST_MS = 1000
const SLOW_MS = 10_000

/**
 * Polls `GET /api/generate`: every second while a job is queued or running, else every 10 s
 * (another tab may start one). `onFinished` fires once for each job that ends while watched.
 */
export function useGeneration(onFinished: (job: JobView) => void) {
  const [state, setState] = useState<GenerationState | null>(null)
  const [offline, setOffline] = useState(false)
  const seen = useRef(new Map<string, JobView['state']>())
  const finished = useRef(onFinished)
  finished.current = onFinished
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const alive = useRef(true)

  const refresh = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current)
    let active = false
    try {
      const next = await fetchGeneration()
      for (const job of next.jobs) {
        const before = seen.current.get(job.id)
        if (before !== undefined && before !== job.state && !isActiveJob(job)) finished.current(job)
        seen.current.set(job.id, job.state)
      }
      active = next.jobs.some(isActiveJob)
      if (!alive.current) return
      setState(next)
      setOffline(false)
    } catch {
      setOffline(true)
    }
    if (alive.current) timer.current = setTimeout(() => void refresh(), active ? FAST_MS : SLOW_MS)
  }, [])

  useEffect(() => {
    alive.current = true
    void refresh()
    return () => {
      alive.current = false
      if (timer.current) clearTimeout(timer.current)
    }
  }, [refresh])

  /** Shows a job the page just created right away and starts fast polling. */
  const track = useCallback(
    (job: JobView) => {
      seen.current.set(job.id, job.state)
      setState((s) => (s ? { ...s, jobs: [job, ...s.jobs.filter((j) => j.id !== job.id)] } : s))
      void refresh()
    },
    [refresh],
  )

  return { state, offline, refresh, track }
}
