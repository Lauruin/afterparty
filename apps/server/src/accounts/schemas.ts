import { ACCESSORIES, AVATAR_COLORS } from '@afterparty/theme/cosmetics'
import { MAX_XP } from '@afterparty/theme/progress'
import { z } from 'zod'
import { passwordHashSchema } from './password.ts'
import { PASSWORD_MAX } from './rules.ts'

/** Zod shapes of the accounts file, the export file and the HTTP bodies (T7.15, D91). */

export const lookSchema = z.strictObject({
  color: z.enum(AVATAR_COLORS),
  accessory: z.enum(ACCESSORIES),
})
export type Look = z.infer<typeof lookSchema>

const xpSchema = z.int().min(0).max(MAX_XP)
const isoDate = z.string().max(40)

/** The XP shown on the final screen: from which value and how much the last session added. */
export const lastAwardSchema = z.strictObject({
  /** `<room code>:<n>`: one award per finished session of a room. */
  room: z.string().max(40),
  xpBefore: xpSchema,
  gained: xpSchema,
})

export const accountRecordSchema = z.strictObject({
  id: z.string().regex(/^a_[A-Za-z0-9_-]{8,32}$/),
  username: z.string().min(1).max(40),
  /** `usernameKey(username)`: unique. */
  key: z.string().min(1).max(80),
  password: passwordHashSchema,
  xp: xpSchema,
  look: lookSchema.nullable(),
  /** A guest device profile was merged in once (D91: max, never summed twice). */
  deviceAttached: z.boolean(),
  last: lastAwardSchema.nullable(),
  createdAt: isoDate,
  lastSeenAt: isoDate,
})
export type AccountRecord = z.infer<typeof accountRecordSchema>

export const sessionRecordSchema = z.strictObject({
  tokenHash: z.string().min(16).max(100),
  accountId: z.string(),
  createdAt: isoDate,
  expiresAt: isoDate,
})
export type SessionRecord = z.infer<typeof sessionRecordSchema>

export const accountsFileSchema = z.strictObject({
  version: z.literal(1),
  accounts: z.array(accountRecordSchema),
  sessions: z.array(sessionRecordSchema),
})
export type AccountsFile = z.infer<typeof accountsFileSchema>

export const EXPORT_FORMAT = 'afterparty-account'

/** Export file: everything needed to recreate the account elsewhere, never a password or token. */
export const accountExportSchema = z.strictObject({
  format: z.literal(EXPORT_FORMAT),
  version: z.literal(1),
  username: z.string().min(1).max(40),
  password: passwordHashSchema,
  progress: z.strictObject({
    xp: xpSchema,
    look: lookSchema.nullable(),
    deviceAttached: z.boolean(),
  }),
  exportedAt: isoDate,
})
export type AccountExport = z.infer<typeof accountExportSchema>

const rawUsername = z.string().max(64)
const rawPassword = z.string().max(PASSWORD_MAX * 4)

/** A guest's device profile offered on login or registration. */
export const deviceProfileSchema = z.strictObject({
  xp: z.number().finite().min(0),
  look: lookSchema.nullable().optional(),
})

export const credentialsBodySchema = z.strictObject({
  username: rawUsername,
  password: rawPassword,
  device: deviceProfileSchema.optional(),
})

export const changePasswordBodySchema = z.strictObject({
  current: rawPassword,
  next: rawPassword,
})

export const passwordBodySchema = z.strictObject({ password: rawPassword })

export const importBodySchema = z.strictObject({
  file: z.unknown(),
  password: rawPassword,
  /** A different username when the file's name is taken on this server. */
  username: rawUsername.optional(),
})
