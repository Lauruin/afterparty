import type { SpriteAnimation, SpritePack } from '@afterparty/sprites'
import { frameImageKey, packVersion } from './sprite-logic.ts'

/** Decoded frame images, filled by `preloadSpritePack`; read synchronously by Phaser textures. */
const images = new Map<string, CanvasImageSource>()
const loading = new Map<string, Promise<void>>()

function decode(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

/**
 * Decodes every frame of `pack` into the image cache. Resolves when done (frames that fail to
 * decode are skipped, so the stick figure remains the fallback for them). Safe to call twice.
 */
export function preloadSpritePack(pack: SpritePack): Promise<void> {
  const version = packVersion(pack)
  const existing = loading.get(version)
  if (existing) return existing
  const jobs: Promise<void>[] = []
  for (const [anim, frames] of Object.entries(pack.animations)) {
    for (const [index, src] of (frames ?? []).entries()) {
      const key = frameImageKey(pack, anim as SpriteAnimation, index)
      if (images.has(key)) continue
      jobs.push(
        decode(src).then((img) => {
          if (img) images.set(key, img)
        }),
      )
    }
  }
  const done = Promise.all(jobs).then(() => undefined)
  loading.set(version, done)
  return done
}

/** The decoded frame, or null while it is still loading (callers fall back to the stick figure). */
export function getFrameImage(
  pack: SpritePack,
  anim: SpriteAnimation,
  index: number,
): CanvasImageSource | null {
  return images.get(frameImageKey(pack, anim, index)) ?? null
}
