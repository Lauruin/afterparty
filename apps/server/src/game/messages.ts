import { BET_TIERS, PACE_STEPS, POWER_UP_IDS } from '@afterparty/engine'
import { SPRITE_ID_RE } from '@afterparty/sprites'
import { ACCESSORIES, AVATAR_COLORS } from '@afterparty/theme/cosmetics'
import { THEME_IDS } from '@afterparty/theme/theme-ids'
import { z } from 'zod'
import { accountTokenSchema } from '../accounts/tokens.ts'

/** Raw name input cap before sanitising (sanitizeName cuts to 16 characters afterwards). */
const MAX_RAW_NAME = 64

/** Player token: random UUID from localStorage (architecture §3). Kept loose: 16 to 64 url-safe chars. */
export const playerTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{16,64}$/)

/** Host secret: 32 random bytes, base64url (43 characters). */
export const hostSecretSchema = z.string().min(1).max(128)

export const joinOptionsSchema = z.discriminatedUnion('role', [
  z.object({ role: z.literal('host'), hostSecret: hostSecretSchema }),
  z.object({ role: z.literal('remote'), hostSecret: hostSecretSchema }),
  z.object({
    role: z.literal('player'),
    name: z.string().max(MAX_RAW_NAME),
    playerToken: playerTokenSchema,
    /** Login token of an optional account (T7.15): XP and unlock checks go to that account. */
    accountToken: accountTokenSchema.optional(),
  }),
])
export type JoinOptions = z.infer<typeof joinOptionsSchema>

const empty = z.object({}).optional()
const id = z.string().min(1).max(64)

/**
 * Client → server messages (architecture §5). Each payload is validated before anything else
 * happens; invalid messages are dropped (debug log only).
 */
export const clientMessageSchemas = {
  ping: z.object({ t: z.number().finite() }),
  mode: z.object({ type: z.string().min(1).max(32), data: z.unknown() }),
  'avatar:reroll': empty,
  /**
   * Pick a look (T7.8, D82). A logged-in player's look must be unlocked on their account (T7.15,
   * D91); a guest's is only checked for being a known colour and accessory (device unlocks
   * cannot be verified).
   */
  'avatar:set': z.object({ color: z.enum(AVATAR_COLORS), accessory: z.enum(ACCESSORIES) }),
  'host:begin': empty,
  'host:next': empty,
  'host:skipRound': empty,
  'host:pause': empty,
  'host:resume': empty,
  /** Live speed control (T7.16, D92): host or remote sets the pace; rate limited per room. */
  'host:pace': z.object({ pace: z.literal(PACE_STEPS) }),
  'host:kick': z.object({ playerId: id }),
  'host:lock': z.object({ locked: z.boolean() }),
  'host:hide': z.object({ entryId: id }),
  'host:voidItem': z.object({ itemId: id }),
  'host:rerollRound': z.object({ roundIndex: z.int().min(0).max(100) }),
  /** final/ended → lobby with scores reset (architecture §3 "play again"). */
  'host:playAgain': empty,
  /** Drawn avatar faces in the lobby (T5.5): chunks like sketch-it strokes, then save. */
  'avatar:stroke': z.object({
    id: z.int(),
    c: z.int(),
    w: z.int(),
    p: z.array(z.int()).max(400),
  }),
  'avatar:undo': empty,
  'avatar:clear': empty,
  /** `kind`: just the face (replaces head + accessory) or the whole character (D67). */
  'avatar:save': z.object({ kind: z.enum(['face', 'body']).default('face') }),
  'avatar:remove': empty,
  /** Presenter remote: remove a player's drawn face (moderation). */
  'host:removeFace': z.object({ playerId: id }),
  /** Host asks for the end-of-session report again (e.g. after a reload). */
  'host:report': empty,
  /** Presenter remote: taboo buzz in dont-say-it (−500 to the explainer). */
  'host:buzz': empty,
  /** Presenter remote: send me the moderation queue. */
  'host:moderation': empty,
  /** Shop phase (T6.2): buy one power-up for the next round, or skip (null). */
  'shop:buy': z.object({ powerUp: z.enum(POWER_UP_IDS).nullable() }),
  /** High Stakes (T6.7): open step = a tier in % or fold; call step = call or fold. */
  'bets:act': z.object({ choice: z.union([z.enum(['fold', 'call']), z.literal(BET_TIERS)]) }),
  /** Player feedback on the final screen (D51). */
  feedback: z.object({
    text: z.string().max(500),
    rating: z.int().min(1).max(5).nullable().optional(),
  }),
} as const

export type ClientMessageType = keyof typeof clientMessageSchemas
export type ClientMessage<K extends ClientMessageType> = z.infer<(typeof clientMessageSchemas)[K]>

export function isClientMessageType(type: unknown): type is ClientMessageType {
  return typeof type === 'string' && Object.hasOwn(clientMessageSchemas, type)
}

/** Session setup from Studio (architecture §8, `plan()` input). */
export const sessionSetupSchema = z.strictObject({
  kind: z.enum(['auto', 'guided', 'manual']),
  durationMin: z.int().min(3).max(120).optional(),
  vibe: z.enum(['chill', 'competitive', 'creative']).optional(),
  focusConceptIds: z.array(z.string().max(40)).max(50).optional(),
  disabledModes: z.array(z.string().max(40)).max(50).optional(),
  teams: z.enum(['auto', 'on', 'off']).optional(),
  manualRounds: z
    .array(
      z.strictObject({
        modeId: z.string().min(1).max(40),
        itemIds: z.array(z.string().max(64)).max(50).optional(),
      }),
    )
    .max(30)
    .optional(),
  /** Only questions about these slides (D50). */
  slides: z.array(z.int().min(1).max(999)).max(999).optional(),
  /** Studio settings (game-modes.md "Time scale", boss-battle `qteEnabled`). */
  settings: z
    .strictObject({
      /** Starting pace (D92); the host can change it live with `host:pace`. */
      timeScale: z.literal(PACE_STEPS).optional(),
      qteEnabled: z.boolean().optional(),
      phoneAnswerText: z.boolean().optional(),
      showMap: z.boolean().optional(),
      powerUps: z.boolean().optional(),
      allIn: z.boolean().optional(),
      bets: z.boolean().optional(),
      adapt: z.boolean().optional(),
      /** Sprite pack id for every character ('' = none); unknown ids are dropped on create. */
      spritePack: z.union([z.literal(''), z.string().regex(SPRITE_ID_RE)]).optional(),
      /** Look of host, phones and remote (T7.17); absent = the default hand-drawn theme. */
      theme: z.enum(THEME_IDS).optional(),
    })
    .optional(),
})
export type SessionSetup = z.infer<typeof sessionSetupSchema>

export const createSessionBodySchema = z.strictObject({
  packSlug: z.string().regex(/^[a-z0-9-]{1,40}$/),
  setup: sessionSetupSchema.default({ kind: 'auto' }),
})
