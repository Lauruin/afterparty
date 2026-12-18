import { useCallback, useEffect, useState } from 'react'
import type { EngineView } from './engines.ts'
import { enginesApi } from './engines-api.ts'

/** The saved external engines (T7.14), loaded once; `set` takes the list a save or delete returned. */
export function useEngines() {
  const [engines, set] = useState<EngineView[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const reload = useCallback(() => {
    enginesApi
      .list()
      .then((list) => {
        set(list)
        setError(null)
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
  }, [])
  useEffect(reload, [reload])
  return { engines, error, set, reload }
}
