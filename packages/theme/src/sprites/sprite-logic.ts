import { animationForPose, type SpriteAnimation, type SpritePack } from '@afterparty/sprites'

/** Geometry shared by the DOM figure and the Phaser texture (fractions of the square box). */
export const SPRITE_LAYOUT = {
  /** Sprite side as a fraction of the box; it sits at the top, centred horizontally. */
  spriteScale: 0.88,
  /** Colour ring (ground ellipse) centre y, radii. */
  ringCy: 0.92,
  ringRx: 0.3,
  ringRy: 0.07,
} as const

export const GHOST_RING = '#B9B4AA'

export interface SpriteSelection {
  /** Animation actually used (idle when the requested one is missing). */
  anim: SpriteAnimation
  index: number
  src: string
  frameCount: number
  /** True when the figure has more than one frame to cycle through (needs a timer). */
  animated: boolean
}

function framesOf(
  pack: SpritePack,
  anim: SpriteAnimation,
): { used: SpriteAnimation; frames: readonly string[] } {
  const own = pack.animations[anim]
  if (own && own.length > 0) return { used: anim, frames: own }
  return { used: 'idle', frames: pack.animations.idle }
}

/**
 * Frame for a stick pose. `walk1` / `walk2` pick frames 0 / 1 (mod length) of the walk animation
 * and are static; other poses cycle with `tick` (a counter at the pack fps) when `cycle` is set.
 */
export function selectSpriteFrame(
  pack: SpritePack,
  pose: string,
  tick = 0,
  cycle = true,
): SpriteSelection {
  const { used, frames } = framesOf(pack, animationForPose(pose))
  const fixed = pose === 'walk1' ? 0 : pose === 'walk2' ? 1 : null
  const n = frames.length
  const raw = fixed ?? (cycle ? Math.max(0, Math.floor(tick)) : 0)
  const index = n > 0 ? raw % n : 0
  return {
    anim: used,
    index,
    src: frames[index] ?? '',
    frameCount: n,
    animated: fixed === null && n > 1,
  }
}

/** Identity of a pack's content for caches: a changed pack (new updatedAt) never reuses entries. */
export function packVersion(pack: SpritePack): string {
  const frames = Object.values(pack.animations).reduce((sum, f) => sum + (f?.length ?? 0), 0)
  return `${pack.id}@${pack.updatedAt ?? `${pack.size}-${pack.fps}-${frames}`}`
}

/** Key of one decoded frame image. */
export function frameImageKey(pack: SpritePack, anim: SpriteAnimation, index: number): string {
  return `${packVersion(pack)}:${anim}:${index}`
}

/** Phaser texture key: pack version, frame, colour, ghost and size. */
export function spriteTextureKey(
  pack: SpritePack,
  sel: Pick<SpriteSelection, 'anim' | 'index'>,
  color: string,
  ghost: boolean,
  px: number,
): string {
  return `spr:${frameImageKey(pack, sel.anim, sel.index)}:${color}:${ghost ? 'g' : 'n'}:${px}`
}
