import { useSyncExternalStore } from 'react'
import { load, save } from '../net/storage.ts'
import {
  parseTtsSettings,
  serializeTtsSettings,
  TTS_STORAGE_KEY,
  type TtsSettings,
} from './settings.ts'

let current = parseTtsSettings(load(TTS_STORAGE_KEY))
const listeners = new Set<() => void>()

export function getTtsSettings(): TtsSettings {
  return current
}

export function updateTtsSettings(patch: (s: TtsSettings) => TtsSettings): void {
  current = parseTtsSettings(serializeTtsSettings(patch(current)))
  save(TTS_STORAGE_KEY, serializeTtsSettings(current))
  for (const fn of listeners) fn()
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

// Another tab (Studio) changed the settings.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key !== TTS_STORAGE_KEY) return
    current = parseTtsSettings(e.newValue)
    for (const fn of listeners) fn()
  })
}

export function useTtsSettings(): TtsSettings {
  return useSyncExternalStore(subscribe, getTtsSettings, getTtsSettings)
}
