import { randomBytes } from 'node:crypto'
import { readFileSync, renameSync } from 'node:fs'
import { mkdir, rename, rm, writeFile } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import { clampXp, levelForXp, MAX_XP } from '@afterparty/theme/progress'
import type { Logger } from '../log.ts'
import type { PasswordHash } from './password.ts'
import {
  type AccountRecord,
  type AccountsFile,
  accountsFileSchema,
  type Look,
  type SessionRecord,
} from './schemas.ts'
import { hashAccountToken, newAccountToken } from './tokens.ts'

export interface AccountStoreOptions {
  now?: () => number
  log?: Logger
  /** How long a login lasts (D91: 90 days). */
  sessionMs?: number
  /** Logins kept per account; the oldest is dropped beyond this. */
  maxSessionsPerAccount?: number
}

export interface NewAccount {
  username: string
  key: string
  password: PasswordHash
  xp?: number
  look?: Look | null
  deviceAttached?: boolean
}

/** Studio list entry: no hash, no tokens. */
export interface AccountSummary {
  id: string
  username: string
  level: number
  xp: number
  createdAt: string
  lastSeenAt: string
}

const DAY_MS = 24 * 60 * 60_000

/**
 * Accounts (T7.15, D91): one JSON file (`<content>/accounts.json`, mode 0600), held in memory.
 * All changes happen synchronously in memory (so checks like "is this name free?" and the insert
 * cannot interleave), then `save()` writes the whole file. Writes are serialised (one at a time,
 * later changes coalesce into the next write) and atomic (temp file + rename).
 */
export class AccountStore {
  private readonly accounts = new Map<string, AccountRecord>()
  private readonly byKey = new Map<string, string>()
  private readonly sessions = new Map<string, SessionRecord>()
  private readonly now: () => number
  private readonly sessionMs: number
  private readonly maxSessions: number
  private dirty = false
  private writing: Promise<void> | null = null

  constructor(
    readonly file: string,
    private readonly opts: AccountStoreOptions = {},
  ) {
    this.now = opts.now ?? Date.now
    this.sessionMs = opts.sessionMs ?? 90 * DAY_MS
    this.maxSessions = opts.maxSessionsPerAccount ?? 10
    this.load()
  }

  private load() {
    let text: string
    try {
      text = readFileSync(this.file, 'utf8')
    } catch {
      return // no file yet
    }
    let data: AccountsFile
    try {
      data = accountsFileSchema.parse(JSON.parse(text))
    } catch {
      // Never overwrite a file we cannot read: move it aside and start empty.
      const aside = `${this.file}.broken-${this.now()}`
      renameSync(this.file, aside)
      this.opts.log?.error('accounts file unreadable, moved aside', { file: basename(aside) })
      return
    }
    for (const a of data.accounts) {
      this.accounts.set(a.id, a)
      this.byKey.set(a.key, a.id)
    }
    const now = this.now()
    for (const s of data.sessions) {
      if (this.accounts.has(s.accountId) && Date.parse(s.expiresAt) > now)
        this.sessions.set(s.tokenHash, s)
    }
  }

  count(): number {
    return this.accounts.size
  }

  list(): AccountSummary[] {
    return [...this.accounts.values()]
      .map((a) => ({
        id: a.id,
        username: a.username,
        level: levelForXp(a.xp),
        xp: a.xp,
        createdAt: a.createdAt,
        lastSeenAt: a.lastSeenAt,
      }))
      .sort((a, b) => a.username.localeCompare(b.username))
  }

  get(id: string): AccountRecord | null {
    return this.accounts.get(id) ?? null
  }

  byUsernameKey(key: string): AccountRecord | null {
    const id = this.byKey.get(key)
    return id ? this.get(id) : null
  }

  /** Adds an account; null when the username (key) is taken. Call `save()` afterwards. */
  create(input: NewAccount): AccountRecord | null {
    if (this.byKey.has(input.key)) return null
    const at = new Date(this.now()).toISOString()
    const account: AccountRecord = {
      id: `a_${randomBytes(12).toString('base64url')}`,
      username: input.username,
      key: input.key,
      password: input.password,
      xp: clampXp(input.xp ?? 0) ?? 0,
      look: input.look ?? null,
      deviceAttached: input.deviceAttached ?? false,
      last: null,
      createdAt: at,
      lastSeenAt: at,
    }
    this.accounts.set(account.id, account)
    this.byKey.set(account.key, account.id)
    this.dirty = true
    return account
  }

  remove(id: string): boolean {
    const a = this.accounts.get(id)
    if (!a) return false
    this.accounts.delete(id)
    this.byKey.delete(a.key)
    for (const [hash, s] of this.sessions) if (s.accountId === id) this.sessions.delete(hash)
    this.dirty = true
    return true
  }

  private update(id: string, change: (a: AccountRecord) => AccountRecord): AccountRecord | null {
    const a = this.accounts.get(id)
    if (!a) return null
    const next = change(a)
    if (next !== a) {
      this.accounts.set(id, next)
      this.dirty = true
    }
    return next
  }

  setPassword(id: string, password: PasswordHash): AccountRecord | null {
    return this.update(id, (a) => ({ ...a, password }))
  }

  setLook(id: string, look: Look): AccountRecord | null {
    return this.update(id, (a) =>
      a.look?.color === look.color && a.look.accessory === look.accessory ? a : { ...a, look },
    )
  }

  /**
   * Merges a guest device profile once (D91): the account keeps the higher XP, the two are never
   * added, and later device profiles are ignored.
   */
  attachDevice(id: string, device: { xp: number; look?: Look | null }): AccountRecord | null {
    return this.update(id, (a) => {
      const xp = clampXp(device.xp) ?? 0
      if (a.deviceAttached || xp <= 0) return a
      return {
        ...a,
        xp: Math.max(a.xp, xp),
        look: a.look ?? device.look ?? null,
        deviceAttached: true,
      }
    })
  }

  /** XP for one finished session; a second award with the same `room` key changes nothing. */
  award(id: string, room: string, gained: number): AccountRecord | null {
    return this.update(id, (a) => {
      if (a.last?.room === room) return a
      const add = clampXp(gained) ?? 0
      return { ...a, xp: Math.min(MAX_XP, a.xp + add), last: { room, xpBefore: a.xp, gained: add } }
    })
  }

  /** A new login for the account; returns the token (stored only as a hash). */
  createSession(accountId: string): string {
    const token = newAccountToken()
    const now = this.now()
    const mine = [...this.sessions.values()]
      .filter((s) => s.accountId === accountId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    for (const old of mine.slice(0, Math.max(0, mine.length - this.maxSessions + 1)))
      this.sessions.delete(old.tokenHash)
    this.sessions.set(hashAccountToken(token), {
      tokenHash: hashAccountToken(token),
      accountId,
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + this.sessionMs).toISOString(),
    })
    this.update(accountId, (a) => ({ ...a, lastSeenAt: new Date(now).toISOString() }))
    this.dirty = true
    return token
  }

  /** The account of a valid, unexpired token, or null. */
  accountForToken(token: string): AccountRecord | null {
    const hash = hashAccountToken(token)
    const s = this.sessions.get(hash)
    if (!s) return null
    if (Date.parse(s.expiresAt) <= this.now()) {
      this.sessions.delete(hash)
      this.dirty = true
      return null
    }
    return this.get(s.accountId)
  }

  revokeToken(token: string): void {
    if (this.sessions.delete(hashAccountToken(token))) this.dirty = true
  }

  /** Ends every login of the account except `keepToken` (after a password change). */
  revokeOthers(accountId: string, keepToken: string): void {
    const keep = hashAccountToken(keepToken)
    for (const [hash, s] of this.sessions) {
      if (s.accountId === accountId && hash !== keep) {
        this.sessions.delete(hash)
        this.dirty = true
      }
    }
  }

  /**
   * Writes pending changes. Resolves once a write that includes every change made before the
   * call has finished; concurrent callers share writes. Rejects when that write fails (the
   * changes stay in memory and go out with the next write).
   */
  async save(): Promise<void> {
    while (this.dirty || this.writing) {
      if (this.writing) {
        await this.writing.catch(() => {})
        continue
      }
      this.dirty = false
      const write = this.writeFile()
      this.writing = write
      try {
        await write
      } catch (e) {
        this.dirty = true
        throw e
      } finally {
        this.writing = null
      }
    }
  }

  private async writeFile(): Promise<void> {
    const data: AccountsFile = {
      version: 1,
      accounts: [...this.accounts.values()],
      sessions: [...this.sessions.values()].filter((s) => Date.parse(s.expiresAt) > this.now()),
    }
    const dir = dirname(this.file)
    await mkdir(dir, { recursive: true })
    const tmp = join(dir, `.${basename(this.file)}.${randomBytes(6).toString('hex')}.tmp`)
    try {
      await writeFile(tmp, `${JSON.stringify(data)}\n`, { mode: 0o600 })
      await rename(tmp, this.file)
    } catch (e) {
      await rm(tmp, { force: true })
      throw e
    }
  }
}
