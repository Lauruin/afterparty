import type { IncomingMessage } from 'node:http'
import { levelForXp } from '@afterparty/theme/progress'
import type { z } from 'zod'
import { HttpError, type Route, readJsonBody, requireStudio, sendJson } from '../http-util.ts'
import type { Logger } from '../log.ts'
import {
  clientAddress,
  createRateLimiter,
  type ProxyTrust,
  type RateLimit,
  type RateLimiter,
} from '../rate-limit.ts'
import { hashPassword, type ScryptParams, verifyAgainstDummy, verifyPassword } from './password.ts'
import { parseUsername, passwordProblem, usernameKey } from './rules.ts'
import {
  type AccountExport,
  type AccountRecord,
  accountExportSchema,
  changePasswordBodySchema,
  credentialsBodySchema,
  EXPORT_FORMAT,
  importBodySchema,
  passwordBodySchema,
} from './schemas.ts'
import type { AccountStore } from './store.ts'
import { bearerToken } from './tokens.ts'

/** Account bodies are small; an export file is about 1 kB. */
export const ACCOUNT_BODY_BYTES = 16 * 1024

export interface AccountLimits {
  /** Logins and password checks per client address. */
  loginPerAddress: RateLimit
  /**
   * Failed logins per username (guessing one account from many addresses). A correct password
   * gives its token back; password checks of a logged-in phone count per session instead.
   */
  loginPerName: RateLimit
  /** New accounts (register, import) per client address. */
  registerPerAddress: RateLimit
}

/** Roomy enough for a party behind one router, tight enough against guessing (D91). */
export const DEFAULT_ACCOUNT_LIMITS: AccountLimits = {
  loginPerAddress: { capacity: 30, perSecond: 0.2 },
  loginPerName: { capacity: 6, perSecond: 1 / 60 },
  registerPerAddress: { capacity: 15, perSecond: 1 / 30 },
}

export interface AccountRoutesOptions {
  store: AccountStore
  studioPassword: string | undefined
  log: Logger
  limits?: Partial<AccountLimits>
  /** Tests only: a cheaper scrypt cost for new hashes (production always uses the default). */
  scryptParams?: ScryptParams
  now?: () => number
  /** Reverse proxies whose `X-Forwarded-For` names the client (default: loopback only). */
  trustProxy?: ProxyTrust | undefined
}

/** What the phone sees of its own account (never the hash). */
export interface AccountView {
  username: string
  xp: number
  level: number
  look: AccountRecord['look']
  last: AccountRecord['last']
  createdAt: string
}

export function accountView(a: AccountRecord): AccountView {
  return {
    username: a.username,
    xp: a.xp,
    level: levelForXp(a.xp),
    look: a.look,
    last: a.last,
    createdAt: a.createdAt,
  }
}

export function accountExport(a: AccountRecord, now: number): AccountExport {
  return {
    format: EXPORT_FORMAT,
    version: 1,
    username: a.username,
    password: a.password,
    progress: { xp: a.xp, look: a.look, deviceAttached: a.deviceAttached },
    exportedAt: new Date(now).toISOString(),
  }
}

function parse<T extends z.ZodType>(schema: T, body: unknown): z.infer<T> {
  const parsed = schema.safeParse(body)
  if (!parsed.success) throw new HttpError(400, 'invalid-body')
  return parsed.data
}

function take(limiter: RateLimiter, key: string) {
  if (!limiter.allow(key)) throw new HttpError(429, 'rate-limited')
}

/**
 * Optional player accounts (T7.15, D91): `/api/account/*` for the player (Bearer token from
 * login/register), `/api/accounts` for Studio moderation. Error messages are short codes the web
 * app translates. Login answers the same for an unknown name and a wrong password.
 */
export function accountRoutes(opts: AccountRoutesOptions): Route[] {
  const { store, log } = opts
  const now = opts.now ?? Date.now
  const limits = { ...DEFAULT_ACCOUNT_LIMITS, ...opts.limits }
  const loginByAddress = createRateLimiter(limits.loginPerAddress, now)
  const loginByName = createRateLimiter(limits.loginPerName, now)
  const registerByAddress = createRateLimiter(limits.registerPerAddress, now)

  const body = (req: IncomingMessage) => readJsonBody(req, ACCOUNT_BODY_BYTES)
  const address = (req: IncomingMessage) => clientAddress(req, opts.trustProxy)

  /**
   * A password check, limited per client address and per target: `name:<key>` for a login or an
   * import (anyone may try any name), `session:<token>` for the owner's change or delete (so
   * strangers guessing at a name cannot lock its owner out of their own settings). Returns a
   * function that gives the target's token back once the password turned out right.
   */
  const limitPasswordCheck = (req: IncomingMessage, target: string) => {
    take(loginByAddress, address(req))
    take(loginByName, target)
    return () => loginByName.refund(target)
  }

  const session = (req: IncomingMessage) => {
    const token = bearerToken(req.headers.authorization)
    const account = token ? store.accountForToken(token) : null
    if (!token || !account) throw new HttpError(401, 'not-logged-in')
    return { token, account }
  }

  const checkNewPassword = (password: string) => {
    const problem = passwordProblem(password)
    if (problem) throw new HttpError(400, problem)
  }

  const loggedIn = async (account: AccountRecord) => {
    const token = store.createSession(account.id)
    await store.save()
    return { token, account: accountView(store.get(account.id) ?? account) }
  }

  return [
    {
      method: 'POST',
      pattern: /^\/api\/account\/register$/,
      handler: async (req, res) => {
        const b = parse(credentialsBodySchema, await body(req))
        take(registerByAddress, address(req))
        const user = parseUsername(b.username)
        if (!user) throw new HttpError(400, 'username-invalid')
        checkNewPassword(b.password)
        if (store.byUsernameKey(user.key)) throw new HttpError(409, 'username-taken')
        const password = await hashPassword(b.password, opts.scryptParams)
        // Checked again after the await: the insert itself is synchronous (store.create).
        const account = store.create({ username: user.name, key: user.key, password })
        if (!account) throw new HttpError(409, 'username-taken')
        if (b.device) store.attachDevice(account.id, b.device)
        log.info('account created', { id: account.id })
        sendJson(res, 201, await loggedIn(account))
      },
    },
    {
      method: 'POST',
      pattern: /^\/api\/account\/login$/,
      handler: async (req, res) => {
        const b = parse(credentialsBodySchema, await body(req))
        const user = parseUsername(b.username)
        const passed = limitPasswordCheck(
          req,
          `name:${user?.key ?? usernameKey(b.username.trim())}`,
        )
        const found = user ? store.byUsernameKey(user.key) : null
        const ok = found
          ? await verifyPassword(b.password, found.password)
          : await verifyAgainstDummy(b.password)
        // Re-read: the account may have been deleted while scrypt ran.
        const account = found && ok ? store.get(found.id) : null
        if (!account) throw new HttpError(401, 'wrong-credentials')
        passed()
        if (b.device) store.attachDevice(account.id, b.device)
        sendJson(res, 200, await loggedIn(account))
      },
    },
    {
      method: 'POST',
      pattern: /^\/api\/account\/logout$/,
      handler: async (req, res) => {
        const token = bearerToken(req.headers.authorization)
        if (token) {
          store.revokeToken(token)
          await store.save()
        }
        sendJson(res, 200, { ok: true })
      },
    },
    {
      method: 'GET',
      pattern: /^\/api\/account$/,
      handler: (req, res) => {
        sendJson(res, 200, { account: accountView(session(req).account) })
      },
    },
    {
      method: 'DELETE',
      pattern: /^\/api\/account$/,
      handler: async (req, res) => {
        const { token, account } = session(req)
        const b = parse(passwordBodySchema, await body(req))
        limitPasswordCheck(req, `session:${token}`)
        if (!(await verifyPassword(b.password, account.password)))
          throw new HttpError(401, 'wrong-password')
        store.remove(account.id)
        await store.save()
        log.info('account deleted', { id: account.id, by: 'owner' })
        sendJson(res, 200, { ok: true })
      },
    },
    {
      method: 'POST',
      pattern: /^\/api\/account\/password$/,
      handler: async (req, res) => {
        const { token, account } = session(req)
        const b = parse(changePasswordBodySchema, await body(req))
        const passed = limitPasswordCheck(req, `session:${token}`)
        if (!(await verifyPassword(b.current, account.password)))
          throw new HttpError(401, 'wrong-password')
        passed()
        checkNewPassword(b.next)
        const password = await hashPassword(b.next, opts.scryptParams)
        if (!store.setPassword(account.id, password)) throw new HttpError(401, 'not-logged-in')
        // Other phones logged in with the old password are logged out.
        store.revokeOthers(account.id, token)
        await store.save()
        sendJson(res, 200, { ok: true })
      },
    },
    {
      method: 'GET',
      pattern: /^\/api\/account\/export$/,
      handler: (req, res) => {
        const { account } = session(req)
        sendJson(res, 200, accountExport(account, now()), {
          'content-disposition': 'attachment; filename="afterparty-account.json"',
        })
      },
    },
    {
      method: 'POST',
      pattern: /^\/api\/account\/import$/,
      handler: async (req, res) => {
        const b = parse(importBodySchema, await body(req))
        take(registerByAddress, address(req))
        const file = accountExportSchema.safeParse(b.file)
        if (!file.success) throw new HttpError(400, 'invalid-file')
        const { password, progress } = file.data
        const passed = limitPasswordCheck(req, `name:${usernameKey(file.data.username)}`)
        if (!(await verifyPassword(b.password, password)))
          throw new HttpError(401, 'wrong-password')
        passed()
        const user = parseUsername(b.username ?? file.data.username)
        if (!user) throw new HttpError(400, 'username-invalid')
        const account = store.create({
          username: user.name,
          key: user.key,
          password,
          xp: progress.xp,
          look: progress.look,
          deviceAttached: progress.deviceAttached,
        })
        if (!account) throw new HttpError(409, 'username-taken')
        log.info('account imported', { id: account.id })
        sendJson(res, 201, await loggedIn(account))
      },
    },
    {
      method: 'GET',
      pattern: /^\/api\/accounts$/,
      handler: (req, res) => {
        requireStudio(req, opts.studioPassword)
        sendJson(res, 200, { count: store.count(), accounts: store.list() })
      },
    },
    {
      method: 'DELETE',
      pattern: /^\/api\/accounts\/([^/]+)$/,
      handler: async (req, res, [id = '']) => {
        requireStudio(req, opts.studioPassword)
        if (!store.remove(id)) throw new HttpError(404, 'account not found')
        await store.save()
        log.info('account deleted', { id, by: 'studio' })
        sendJson(res, 200, { ok: true })
      },
    },
  ]
}
