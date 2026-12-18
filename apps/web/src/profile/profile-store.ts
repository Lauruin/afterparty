import { load } from '../net/storage.ts'
import { type Profile, parseProfile } from './profile.ts'

const KEY = 'afterparty.profile'

export function loadProfile(): Profile {
  return parseProfile(load(KEY))
}

export function saveProfile(profile: Profile): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(profile))
  } catch {
    // storage disabled: the profile just does not persist
  }
}
