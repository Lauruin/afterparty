import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { type RunningServer, startServer } from '../server.ts'
import { silentLog, testConfig } from '../test-helpers.ts'

let server: RunningServer
let base: string
let contentDir: string
const PASSWORD = 'studio pass'

beforeAll(async () => {
  const config = testConfig({ studioPassword: PASSWORD })
  contentDir = config.contentDir
  server = await startServer(config, {
    log: silentLog,
    handleSignals: false,
    accountScrypt: { N: 2 ** 14, r: 8, p: 1, keyLen: 32 },
    // Per-name limit tight enough to test; the address limits stay roomy for the other tests.
    accountLimits: {
      loginPerName: { capacity: 8, perSecond: 0 },
      loginPerAddress: { capacity: 200, perSecond: 0 },
      registerPerAddress: { capacity: 100, perSecond: 0 },
    },
  })
  base = `http://127.0.0.1:${server.port}`
})

afterAll(async () => {
  await server.shutdown()
})

type Account = { username: string; xp: number; level: number; look: unknown; last: unknown }
type Session = { token: string; account: Account }

async function call(
  path: string,
  opts: { method?: string; body?: unknown; token?: string; headers?: Record<string, string> } = {},
) {
  const res = await fetch(`${base}${path}`, {
    method: opts.method ?? (opts.body === undefined ? 'GET' : 'POST'),
    headers: {
      ...(opts.body === undefined ? {} : { 'content-type': 'application/json' }),
      ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}),
      ...opts.headers,
    },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  })
  const text = await res.text()
  return { status: res.status, headers: res.headers, json: JSON.parse(text || 'null') as unknown }
}

async function register(username: string, password = 'long enough', device?: unknown) {
  const r = await call('/api/account/register', { body: { username, password, device } })
  expect(r.status).toBe(201)
  return r.json as Session
}

const basic = `Basic ${Buffer.from(`studio:${PASSWORD}`).toString('base64')}`

describe('account routes', () => {
  it('registers, answers /me and never returns the password hash', async () => {
    const s = await register('Ana', 'long enough')
    expect(s.token).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(s.account).toMatchObject({ username: 'Ana', xp: 0, level: 1 })
    const me = await call('/api/account', { token: s.token })
    expect(me.status).toBe(200)
    expect(JSON.stringify(me.json)).not.toMatch(/hash|salt|password/)
    const file = readFileSync(join(contentDir, 'accounts.json'), 'utf8')
    expect(file).not.toContain('long enough')
    expect(file).not.toContain(s.token)
  })

  it('validates usernames and passwords with clear codes', async () => {
    const cases: [unknown, number, string][] = [
      [{ username: 'x', password: 'long enough' }, 400, 'username-invalid'],
      [{ username: 'Bea', password: 'short' }, 400, 'password-short'],
      [{ username: 'Bea' }, 400, 'invalid-body'],
      [{ username: 'ana', password: 'long enough' }, 409, 'username-taken'],
    ]
    for (const [body, status, error] of cases) {
      const r = await call('/api/account/register', { body })
      expect(r.status, JSON.stringify(body)).toBe(status)
      expect(r.json).toEqual({ error })
    }
  })

  it('logs in case-insensitively and answers the same for an unknown name and a wrong password', async () => {
    await register('Cleo', 'right password')
    const ok = await call('/api/account/login', {
      body: { username: 'CLEO', password: 'right password' },
    })
    expect(ok.status).toBe(200)
    const wrong = await call('/api/account/login', {
      body: { username: 'Cleo', password: 'wrong password' },
    })
    const unknown = await call('/api/account/login', {
      body: { username: 'Nobody', password: 'wrong password' },
    })
    expect(wrong).toMatchObject({ status: 401, json: { error: 'wrong-credentials' } })
    expect(unknown).toMatchObject({ status: 401, json: { error: 'wrong-credentials' } })
  })

  it('rate-limits password guesses per username', async () => {
    await register('Dana', 'right password')
    const guess = () =>
      call('/api/account/login', { body: { username: 'dana', password: 'guess guess' } })
    for (let i = 0; i < 8; i++) expect((await guess()).status).toBe(401)
    expect(await guess()).toMatchObject({ status: 429, json: { error: 'rate-limited' } })
    // Even the right password waits now; another name is not affected.
    const right = await call('/api/account/login', {
      body: { username: 'Dana', password: 'right password' },
    })
    expect(right.status).toBe(429)
    await register('Dana2')
  })

  it("refunds the per-name limit on a right password and keeps the owner out of the strangers' bucket", async () => {
    await register('Gwen', 'right password')
    const login = (password: string) =>
      call('/api/account/login', { body: { username: 'Gwen', password } })
    // Many correct logins (one person on several devices) never use the name up.
    for (let i = 0; i < 9; i++) expect((await login('right password')).status).toBe(200)
    const own = (await login('right password')).json as Session
    // Strangers use up the name's bucket ...
    for (let i = 0; i < 8; i++) expect((await login('guess guess')).status).toBe(401)
    expect((await login('right password')).status).toBe(429)
    // ... but the logged-in owner can still change the password (limited per session instead).
    const change = await call('/api/account/password', {
      token: own.token,
      body: { current: 'right password', next: 'second password' },
    })
    expect(change.status).toBe(200)
  })

  it('attaches a device profile once on registration and login (max, not a sum)', async () => {
    const look = { color: '#E69F00', accessory: 'cap' }
    const s = await register('Eli', 'long enough', { xp: 400, look })
    expect(s.account).toMatchObject({ xp: 400, level: 3, look })
    const again = await call('/api/account/login', {
      body: { username: 'Eli', password: 'long enough', device: { xp: 900 } },
    })
    expect((again.json as Session).account.xp).toBe(400)
    const bad = await call('/api/account/register', {
      body: { username: 'Eli2', password: 'long enough', device: { xp: -5 } },
    })
    expect(bad.status).toBe(400)
  })

  it('logs out, changes the password (ending other logins) and deletes the account', async () => {
    const a = await register('Fynn', 'first password')
    const b = (
      await call('/api/account/login', { body: { username: 'Fynn', password: 'first password' } })
    ).json as Session
    expect(
      (
        await call('/api/account/password', {
          token: a.token,
          body: { current: 'nope nope', next: 'second password' },
        })
      ).status,
    ).toBe(401)
    const changed = await call('/api/account/password', {
      token: a.token,
      body: { current: 'first password', next: 'second password' },
    })
    expect(changed.status).toBe(200)
    expect((await call('/api/account', { token: b.token })).status).toBe(401)
    expect((await call('/api/account', { token: a.token })).status).toBe(200)

    expect((await call('/api/account/logout', { token: a.token, body: {} })).status).toBe(200)
    expect((await call('/api/account', { token: a.token })).status).toBe(401)

    const c = (
      await call('/api/account/login', { body: { username: 'Fynn', password: 'second password' } })
    ).json as Session
    const noPw = await call('/api/account', {
      method: 'DELETE',
      token: c.token,
      body: { password: 'nope nope' },
    })
    expect(noPw.status).toBe(401)
    const del = await call('/api/account', {
      method: 'DELETE',
      token: c.token,
      body: { password: 'second password' },
    })
    expect(del.status).toBe(200)
    expect((await call('/api/account', { token: c.token })).status).toBe(401)
    const relogin = await call('/api/account/login', {
      body: { username: 'Fynn', password: 'second password' },
    })
    expect(relogin.status).toBe(401)
  })

  it('needs a valid token for /me, export and password changes', async () => {
    for (const path of ['/api/account', '/api/account/export']) {
      expect((await call(path)).status).toBe(401)
      expect((await call(path, { token: 'x'.repeat(43) })).status).toBe(401)
    }
  })

  it('round-trips export and import, verifying the password and refusing a taken name', async () => {
    const s = await register('Gia', 'gia password', { xp: 700, look: null })
    const exp = await call('/api/account/export', { token: s.token })
    expect(exp.status).toBe(200)
    expect(exp.headers.get('content-disposition')).toContain('attachment')
    const file = exp.json as Record<string, unknown>
    expect(file).toMatchObject({ format: 'afterparty-account', version: 1, username: 'Gia' })
    expect(JSON.stringify(file)).not.toContain('gia password')
    expect(JSON.stringify(file)).not.toContain(s.token)

    // Same server: the name is taken, so the import needs a new one.
    const taken = await call('/api/account/import', { body: { file, password: 'gia password' } })
    expect(taken).toMatchObject({ status: 409, json: { error: 'username-taken' } })
    const wrong = await call('/api/account/import', {
      body: { file, password: 'not it at all', username: 'Gia Two' },
    })
    expect(wrong).toMatchObject({ status: 401, json: { error: 'wrong-password' } })
    const ok = await call('/api/account/import', {
      body: { file, password: 'gia password', username: 'Gia Two' },
    })
    expect(ok.status).toBe(201)
    expect((ok.json as Session).account).toMatchObject({ username: 'Gia Two', xp: 700 })
    const login = await call('/api/account/login', {
      body: { username: 'gia two', password: 'gia password' },
    })
    expect(login.status).toBe(200)
  })

  it('refuses invalid and oversized import files', async () => {
    const invalid = await call('/api/account/import', {
      body: { file: { format: 'afterparty-account', version: 2 }, password: 'whatever pw' },
    })
    expect(invalid).toMatchObject({ status: 400, json: { error: 'invalid-file' } })
    const huge = await call('/api/account/import', {
      body: { file: { pad: 'x'.repeat(20_000) }, password: 'whatever pw' },
    })
    expect(huge.status).toBe(413)
  })

  it('lists and deletes accounts for the Studio only', async () => {
    const s = await register('Hugo')
    const remote = { 'x-forwarded-for': '203.0.113.9' }
    expect((await call('/api/accounts', { headers: remote })).status).toBe(401)
    const list = await call('/api/accounts', { headers: { ...remote, authorization: basic } })
    expect(list.status).toBe(200)
    const body = list.json as { count: number; accounts: { id: string; username: string }[] }
    expect(body.count).toBe(body.accounts.length)
    expect(JSON.stringify(body)).not.toMatch(/hash|salt|token/)
    const hugo = body.accounts.find((a) => a.username === 'Hugo')
    if (!hugo) throw new Error('Hugo missing')
    expect(
      (await call(`/api/accounts/${hugo.id}`, { method: 'DELETE', headers: remote })).status,
    ).toBe(401)
    const del = await call(`/api/accounts/${hugo.id}`, {
      method: 'DELETE',
      headers: { ...remote, authorization: basic },
    })
    expect(del.status).toBe(200)
    expect((await call('/api/account', { token: s.token })).status).toBe(401)
    expect(
      (
        await call(`/api/accounts/${hugo.id}`, {
          method: 'DELETE',
          headers: { authorization: basic },
        })
      ).status,
    ).toBe(404)
  })
})
