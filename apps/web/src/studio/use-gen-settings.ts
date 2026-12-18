import { useCallback, useRef, useState } from 'react'
import { load, save } from '../net/storage.ts'
import { mergeStoredSettings } from './gen-settings-merge.ts'
import { GEN_STORAGE_KEY, type GenSettings, parseGenSettings } from './generation.ts'

/**
 * The generator settings of this browser (`afterparty.generator`), shared with the Generate form.
 * A patch is merged into what is stored right now, so fields this page does not know survive, and
 * a key typed with "remember" off stays in this page's memory (it is never written).
 */
export function useGenSettings() {
  const [settings, setSettings] = useState<GenSettings>(() =>
    parseGenSettings(load(GEN_STORAGE_KEY)),
  )
  const current = useRef(settings)
  const patch = useCallback((p: Partial<GenSettings>) => {
    const raw = load(GEN_STORAGE_KEY)
    const stored = parseGenSettings(raw)
    const { anthropicKey, customKey } = current.current
    const next = {
      ...stored,
      anthropicKey: stored.anthropicKey || anthropicKey,
      customKey: stored.customKey || customKey,
      ...p,
    }
    save(GEN_STORAGE_KEY, mergeStoredSettings(raw, next))
    current.current = next
    setSettings(next)
  }, [])
  return { settings, patch }
}

/** "Remember on this device" starts ON on the Options page until the user has chosen otherwise. */
export function rememberDefault(settings: GenSettings): boolean {
  return settings.remember || load(GEN_STORAGE_KEY) === null
}
