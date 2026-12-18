import { z } from 'zod'
import {
  DEFAULT_FPS,
  FRAME_PREFIX,
  MAX_FPS,
  MAX_FRAME_CHARS,
  MAX_FRAMES,
  MAX_NAME_CHARS,
  MIN_FPS,
  SPRITE_ANIMATIONS,
  SPRITE_ID_RE,
  type SpriteAnimation,
  type SpriteSize,
} from './constants.ts'
import { BLANK_FRAME_PNG } from './png.ts'

const BASE64_RE = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/

const frameSchema = z
  .string()
  .max(MAX_FRAME_CHARS)
  .refine((s) => s.startsWith(FRAME_PREFIX), { message: `frame must start with ${FRAME_PREFIX}` })
  .refine(
    (s) => {
      const body = s.slice(FRAME_PREFIX.length)
      return body.length > 0 && BASE64_RE.test(body)
    },
    { message: 'frame must be non-empty base64' },
  )

const framesSchema = z.array(frameSchema).min(1).max(MAX_FRAMES)

export const spritePackSchema = z.strictObject({
  version: z.literal(1),
  id: z.string().regex(SPRITE_ID_RE),
  name: z.string().trim().min(1).max(MAX_NAME_CHARS),
  size: z.union([z.literal(16), z.literal(24), z.literal(32), z.literal(48), z.literal(64)]),
  fps: z.number().int().min(MIN_FPS).max(MAX_FPS),
  animations: z.strictObject({
    idle: framesSchema,
    walk: framesSchema.optional(),
    cheer: framesSchema.optional(),
    fall: framesSchema.optional(),
  }),
  updatedAt: z.string().max(40).optional(),
})

export type SpritePack = z.infer<typeof spritePackSchema>

/** List row for the Studio: `frameCount` counts frames over all animations, `thumb` is the first idle frame. */
export type SpritePackSummary = {
  id: string
  name: string
  size: SpriteSize
  fps: number
  updatedAt: string
  frameCount: number
  thumb: string | null
}

/** A new pack with one transparent idle frame (PNG made by the pure encoder, no canvas needed). */
export function emptyPack(id: string, name: string, size: SpriteSize): SpritePack {
  return {
    version: 1,
    id,
    name,
    size,
    fps: DEFAULT_FPS,
    animations: { idle: [BLANK_FRAME_PNG(size)] },
  }
}

/** Summary row of a pack; `updatedAt` falls back to the given value (e.g. file mtime) or ''. */
export function summarizePack(pack: SpritePack, updatedAt?: string): SpritePackSummary {
  const frameCount = SPRITE_ANIMATIONS.reduce((n, a) => n + (pack.animations[a]?.length ?? 0), 0)
  return {
    id: pack.id,
    name: pack.name,
    size: pack.size,
    fps: pack.fps,
    updatedAt: pack.updatedAt ?? updatedAt ?? '',
    frameCount,
    thumb: pack.animations.idle[0] ?? null,
  }
}

/** Which animations the pack actually has. */
export function packAnimations(pack: SpritePack): SpriteAnimation[] {
  return SPRITE_ANIMATIONS.filter((a) => (pack.animations[a]?.length ?? 0) > 0)
}
