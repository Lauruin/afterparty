import { useSyncExternalStore } from 'react'
import { load, save } from '../net/storage.ts'
import * as api from './api.ts'
import { AccountError } from './errors.ts'
import { type AccountView, parseAccountView } from './view.ts'

/**
 * The optional login on this device (T7.15, D91): the session token and a cached copy of the
 * account in localStorage `afterparty.account`. Shared by the join page and the phone lobby.
 * Logged out = guest (the device profile is used).
 */
export interface AccountState {
  token: string | null
  account: AccountView | null
}

export const ACCOUNT_STORAGE_KEY = 'afterparty.account'
const GUEST: AccountState = { token: null, account: null }

export function parseStoredAccount(json: string | null): AccountState {
  if (!json) return GUEST
  try {
    const o = JSON.parse(json) as { token?: unknown; account?: unknown }
    const account = parseAccountView(o.account)
    return typeof o.token === 'string' && /^[A-Za-z0-9_-]{43}$/.test(o.token) && account
      ? { token: o.token, account }
      : GUEST
  } catch {
    return GUEST
  }
}

let current: AccountState = parseStoredAccount(load(ACCOUNT_STORAGE_KEY))
const listeners = new Set<() => void>()

function set(next: AccountState) {
  current = next
  if (next.token) save(ACCOUNT_STORAGE_KEY, JSON.stringify(next))
  else {
    try {
      localStorage.removeItem(ACCOUNT_STORAGE_KEY)
    } catch {
      // storage disabled
    }
  }
  for (const fn of listeners) fn()
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function getAccountState(): AccountState {
  return current
}

export function useAccountState(): AccountState {
  return useSyncExternalStore(subscribe, getAccountState, getAccountState)
}

export function setLoggedIn(result: api.LoggedIn): void {
  set({ token: result.token, account: result.account })
}

/** Forget the login on this device (the server session is ended separately). */
export function forgetLogin(): void {
  set(GUEST)
}

/**
 * Reloads the account from the server. An expired or deleted login turns this device back into
 * a guest; being offline keeps the cached copy.
 */
export async function refreshAccount(): Promise<void> {
  const token = current.token
  if (!token) return
  try {
    const account = await api.fetchAccount(token)
    if (current.token === token) set({ token, account })
  } catch (e) {
    if (e instanceof AccountError && e.code === 'not-logged-in' && current.token === token)
      forgetLogin()
  }
}

/** Logs out here and on the server (best effort: the device forgets the token either way). */
export async function logout(): Promise<void> {
  const token = current.token
  forgetLogin()
  if (token) await api.logout(token).catch(() => {})
}
