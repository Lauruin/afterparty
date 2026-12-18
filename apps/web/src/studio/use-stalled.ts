import { useEffect, useState } from 'react'

/** True once `signature` has stayed the same for `ms` while `active` (a job that looks stuck). */
export function useStalled(signature: string, active: boolean, ms: number): boolean {
  const [stalled, setStalled] = useState(false)
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new signature restarts the timer
  useEffect(() => {
    setStalled(false)
    if (!active) return
    const timer = setTimeout(() => setStalled(true), ms)
    return () => clearTimeout(timer)
  }, [signature, active, ms])
  return stalled
}
