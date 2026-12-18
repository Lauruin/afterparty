import type { SpriteAnimation } from './constants.ts'
import type { SpritePack } from './pack.ts'

export type SpriteFrame = { anim: SpriteAnimation; index: number; src: string }

/**
 * The frame to show at `timeMs`: `index = floor(timeMs / 1000 * fps) % frames.length`.
 * A missing animation falls back to idle (`anim` in the result is the one actually used).
 */
export function frameAt(pack: SpritePack, anim: SpriteAnimation, timeMs: number): SpriteFrame {
  const own = pack.animations[anim]
  const used: SpriteAnimation = own && own.length > 0 ? anim : 'idle'
  const frames = used === anim && own ? own : pack.animations.idle
  const t = Number.isFinite(timeMs) ? Math.max(0, timeMs) : 0
  const index = Math.floor((t / 1000) * pack.fps) % frames.length
  return { anim: used, index, src: frames[index] ?? '' }
}

/** Stick-figure pose name to sprite animation; unknown poses map to idle. */
export function animationForPose(pose: string): SpriteAnimation {
  if (pose === 'walk' || pose === 'walk1' || pose === 'walk2') return 'walk'
  if (pose === 'cheer') return 'cheer'
  if (pose === 'fall') return 'fall'
  return 'idle'
}
