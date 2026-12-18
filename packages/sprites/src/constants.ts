export const PACKAGE_NAME = '@afterparty/sprites'

/** Animations a pack can hold. `idle` is required, the others fall back to it. */
export const SPRITE_ANIMATIONS = ['idle', 'walk', 'cheer', 'fall'] as const
export type SpriteAnimation = (typeof SPRITE_ANIMATIONS)[number]

/** Allowed square frame edge lengths in pixels. */
export const SPRITE_SIZES = [16, 24, 32, 48, 64] as const
export type SpriteSize = (typeof SPRITE_SIZES)[number]

export const MAX_FRAMES = 6
export const MIN_FPS = 1
export const MAX_FPS = 12
export const DEFAULT_FPS = 6

/** A pack id: the file name under `content/sprites/` (lowercase kebab-case, max 40). */
export const SPRITE_ID_RE = /^[a-z0-9-]{1,40}$/

export const FRAME_PREFIX = 'data:image/png;base64,'

/** Upper bound for one frame string (prefix included). A 64x64 PNG is well below 30k. */
export const MAX_FRAME_CHARS = 60_000

export const MAX_NAME_CHARS = 60
