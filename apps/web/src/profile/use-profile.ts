import { useSyncExternalStore } from 'react'
import type { Profile } from './profile.ts'
import { loadProfile, saveProfile } from './profile-store.ts'

/**
 * The device profile as one shared store (several screens read it; the account sheet marks it
 * attached, T7.15), saved to localStorage on every change.
 */
let current: Profile | null = null
const listeners = new Set<() => void>()

function getProfile(): Profile {
  current ??= loadProfile()
  return current
}

export function updateProfile(change: (p: Profile) => Profile): void {
  const next = change(getProfile())
  if (next === current) return
  current = next
  saveProfile(next)
  for (const fn of listeners) fn()
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function useProfile(): [Profile, (change: (p: Profile) => Profile) => void] {
  return [useSyncExternalStore(subscribe, getProfile, getProfile), updateProfile]
}
