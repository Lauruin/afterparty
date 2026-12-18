import type { Look } from '../profile/profile.ts'
import { AccountError, errorCode } from './errors.ts'
import { type AccountView, parseAccountView } from './view.ts'

/** HTTP calls of the account API (T7.15, D91). Every failure is an `AccountError`. */

export interface LoggedIn {
  token: string
  account: AccountView
}

export interface DeviceOffer {
  xp: number
  look: Look | null
}

async function request(
  path: string,
  opts: { method?: string; token?: string | null; body?: unknown } = {},
): Promise<unknown> {
  let res: Response
  try {
    res = await fetch(path, {
      method: opts.method ?? (opts.body === undefined ? 'GET' : 'POST'),
      headers: {
        ...(opts.body === undefined ? {} : { 'content-type': 'application/json' }),
        ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}),
      },
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    })
  } catch {
    throw new AccountError('offline')
  }
  const body: unknown = await res.json().catch(() => null)
  if (!res.ok) throw new AccountError(errorCode(res.status, body))
  return body
}

function loggedIn(body: unknown): LoggedIn {
  const o = (body ?? {}) as { token?: unknown; account?: unknown }
  const account = parseAccountView(o.account)
  if (typeof o.token !== 'string' || !account) throw new AccountError('other')
  return { token: o.token, account }
}

export async function register(
  username: string,
  password: string,
  device?: DeviceOffer,
): Promise<LoggedIn> {
  return loggedIn(await request('/api/account/register', { body: { username, password, device } }))
}

export async function login(
  username: string,
  password: string,
  device?: DeviceOffer,
): Promise<LoggedIn> {
  return loggedIn(await request('/api/account/login', { body: { username, password, device } }))
}

/** The account of `token`; throws `AccountError('not-logged-in')` when it is no longer valid. */
export async function fetchAccount(token: string): Promise<AccountView> {
  const body = (await request('/api/account', { token })) as { account?: unknown } | null
  const account = parseAccountView(body?.account)
  if (!account) throw new AccountError('other')
  return account
}

export async function logout(token: string): Promise<void> {
  await request('/api/account/logout', { token, body: {} })
}

export async function changePassword(token: string, current: string, next: string) {
  await request('/api/account/password', { token, body: { current, next } })
}

export async function deleteAccount(token: string, password: string): Promise<void> {
  await request('/api/account', { method: 'DELETE', token, body: { password } })
}

/** The export file as text (saved by the browser as a download). */
export async function exportAccount(token: string): Promise<string> {
  return `${JSON.stringify(await request('/api/account/export', { token }), null, 2)}\n`
}

export async function importAccount(
  file: unknown,
  password: string,
  username?: string,
): Promise<LoggedIn> {
  return loggedIn(await request('/api/account/import', { body: { file, password, username } }))
}
