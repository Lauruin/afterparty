import { useCallback, useState } from 'react'
import { errorKey } from './errors.ts'

/**
 * Runs one account request at a time for a form: `busy` while it runs, `error` as an i18n key
 * when it failed. `run` resolves to true on success.
 */
export function useAccountAction() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const run = useCallback(async (action: () => Promise<unknown>): Promise<boolean> => {
    setBusy(true)
    setError(null)
    try {
      await action()
      return true
    } catch (e) {
      setError(errorKey(e))
      return false
    } finally {
      setBusy(false)
    }
  }, [])
  return { busy, error, setError, run }
}
