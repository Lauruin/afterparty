import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { silentLog } from '../test-helpers.ts'
import { hashPassword, type PasswordHash } from './password.ts'
import { accountsFileSchema } from './schemas.ts'
import { AccountStore } from './store.ts'

let hash: PasswordHash
beforeAll(async () => {
  hash = await hashPassword('test password')
})

function tempFile(): string {
  return join(mkdtempSync(join(tmpdir(), 'afterparty-accounts-')), 'accounts.json')
}

function newAccount(store: AccountStore, name: string) {
  return store.create({ username: name, key: name.toLowerCase(), password: hash })
}

describe('AccountStore', () => {
  it('creates accounts with unique keys and reloads them from disk', async () => {
    const file = tempFile()
    const store = new AccountStore(file)
    const ana = newAccount(store, 'Ana')
    expect(ana?.id).toMatch(/^a_/)
    expect(newAccount(store, 'ANA')).toBeNull()
    await store.save()
    const again = new AccountStore(file)
    expect(again.count()).toBe(1)
    expect(again.byUsernameKey('ana')?.username).toBe('Ana')
    expect(statSync(file).mode & 0o777).toBe(0o600)
  })

  it('lets only one of two concurrent registrations of a name win', async () => {
    const store = new AccountStore(tempFile())
    const results = await Promise.all(
      ['Bo', 'bo', 'BO'].map(async (n) => {
        await Promise.resolve()
        const a = newAccount(store, n)
        await store.save()
        return a
      }),
    )
    expect(results.filter(Boolean)).toHaveLength(1)
    expect(store.count()).toBe(1)
  })

  it('serialises concurrent saves: the file ends with every change and no temp files', async () => {
    const file = tempFile()
    const store = new AccountStore(file)
    await Promise.all(
      Array.from({ length: 40 }, async (_, i) => {
        newAccount(store, `P${i}`)
        await store.save()
      }),
    )
    const data = accountsFileSchema.parse(JSON.parse(readFileSync(file, 'utf8')))
    expect(data.accounts).toHaveLength(40)
    expect(readdirSync(join(file, '..')).filter((f) => f.endsWith('.tmp'))).toEqual([])
  })

  it('keeps changes in memory and retries when a write fails', async () => {
    const file = tempFile()
    // The target path is a non-empty directory: the rename onto it fails.
    mkdirSync(join(file, 'blocker'), { recursive: true })
    const store = new AccountStore(file)
    newAccount(store, 'Cy')
    await expect(store.save()).rejects.toThrow()
    expect(readdirSync(join(file, '..')).some((f) => f.endsWith('.tmp'))).toBe(false)
    expect(store.count()).toBe(1)
    rmSync(file, { recursive: true })
    await store.save()
    expect(new AccountStore(file).count()).toBe(1)
  })

  it('moves an unreadable file aside instead of overwriting it', () => {
    const file = tempFile()
    writeFileSync(file, '{"version":1,"accounts":[{"broken":true}],"sessions":[]}')
    const store = new AccountStore(file, { log: silentLog })
    expect(store.count()).toBe(0)
    const names = readdirSync(join(file, '..'))
    expect(names.some((n) => n.startsWith('accounts.json.broken-'))).toBe(true)
  })

  it('removes an account with its logins', async () => {
    const store = new AccountStore(tempFile())
    const a = newAccount(store, 'Dee')
    if (!a) throw new Error('no account')
    const token = store.createSession(a.id)
    expect(store.remove(a.id)).toBe(true)
    expect(store.accountForToken(token)).toBeNull()
    expect(newAccount(store, 'dee')).not.toBeNull()
  })
})

describe('login sessions', () => {
  it('stores only token hashes and expires them', async () => {
    let now = 1_000_000
    const file = tempFile()
    const store = new AccountStore(file, { now: () => now, sessionMs: 1000 })
    const a = newAccount(store, 'Eve')
    if (!a) throw new Error('no account')
    const token = store.createSession(a.id)
    expect(store.accountForToken(token)?.id).toBe(a.id)
    await store.save()
    expect(readFileSync(file, 'utf8')).not.toContain(token)
    now += 1000
    expect(store.accountForToken(token)).toBeNull()
  })

  it('keeps a bounded number of logins and can end the others', () => {
    const store = new AccountStore(tempFile(), { maxSessionsPerAccount: 2 })
    const a = newAccount(store, 'Fay')
    if (!a) throw new Error('no account')
    const [t1, t2, t3] = [
      store.createSession(a.id),
      store.createSession(a.id),
      store.createSession(a.id),
    ]
    expect(store.accountForToken(t1)).toBeNull()
    expect(store.accountForToken(t2)).not.toBeNull()
    store.revokeOthers(a.id, t3)
    expect(store.accountForToken(t2)).toBeNull()
    expect(store.accountForToken(t3)).not.toBeNull()
    store.revokeToken(t3)
    expect(store.accountForToken(t3)).toBeNull()
  })

  it('drops expired logins when loading', async () => {
    let now = 0
    const file = tempFile()
    const store = new AccountStore(file, { now: () => now, sessionMs: 10 })
    const a = newAccount(store, 'Gus')
    if (!a) throw new Error('no account')
    const token = store.createSession(a.id)
    await store.save()
    now = 100
    expect(new AccountStore(file, { now: () => now }).accountForToken(token)).toBeNull()
  })
})

describe('progress', () => {
  it('awards once per room key', () => {
    const store = new AccountStore(tempFile())
    const a = newAccount(store, 'Hal')
    if (!a) throw new Error('no account')
    expect(store.award(a.id, 'ABCD:1', 120)?.xp).toBe(120)
    expect(store.award(a.id, 'ABCD:1', 120)?.xp).toBe(120)
    const b = store.award(a.id, 'ABCD:2', 30)
    expect(b?.xp).toBe(150)
    expect(b?.last).toEqual({ room: 'ABCD:2', xpBefore: 120, gained: 30 })
    expect(store.award('a_missing', 'X:1', 10)).toBeNull()
  })

  it('attaches a device profile once, taking the max', () => {
    const store = new AccountStore(tempFile())
    const a = newAccount(store, 'Ivy')
    if (!a) throw new Error('no account')
    store.award(a.id, 'R:1', 200)
    const look = { color: '#E69F00', accessory: 'cap' } as const
    expect(store.attachDevice(a.id, { xp: 0 })?.deviceAttached).toBe(false)
    const merged = store.attachDevice(a.id, { xp: 150, look })
    expect(merged).toMatchObject({ xp: 200, deviceAttached: true, look })
    expect(store.attachDevice(a.id, { xp: 5000 })?.xp).toBe(200)
  })

  it('stores the chosen look', () => {
    const store = new AccountStore(tempFile())
    const a = newAccount(store, 'Jo')
    if (!a) throw new Error('no account')
    expect(store.setLook(a.id, { color: '#56B4E9', accessory: 'bow' })?.look?.accessory).toBe('bow')
    expect(store.list()[0]).toMatchObject({ username: 'Jo', level: 1 })
  })
})
