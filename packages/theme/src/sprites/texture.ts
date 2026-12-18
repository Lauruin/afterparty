import type { SpritePack } from '@afterparty/sprites'
import type Phaser from 'phaser'
import { colors } from '../tokens.ts'
import { getFrameImage } from './frame-images.ts'
import { GHOST_RING, SPRITE_LAYOUT, selectSpriteFrame, spriteTextureKey } from './sprite-logic.ts'

/**
 * Phaser texture for one sprite pose with the colour ring baked in below the sprite. Returns
 * null while the frame image is not decoded (see `preloadSpritePack`); the caller then uses the
 * stick figure texture for that call. The key includes pack id + updatedAt + frame, so a changed
 * pack never serves stale textures, and textures made before the pack loaded are never reused.
 */
export function ensureSpriteTexture(
  scene: Phaser.Scene,
  pack: SpritePack,
  color: string,
  pose: string,
  opts: { ghost?: boolean; px?: number; frame?: number } = {},
): string | null {
  const ghost = opts.ghost ?? false
  const px = opts.px ?? 96
  const sel = selectSpriteFrame(pack, pose, opts.frame ?? 0)
  const key = spriteTextureKey(pack, sel, color, ghost, px)
  if (scene.textures.exists(key)) return key
  const img = getFrameImage(pack, sel.anim, sel.index)
  if (!img) return null
  const canvas = document.createElement('canvas')
  canvas.width = px
  canvas.height = px
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const L = SPRITE_LAYOUT
  ctx.fillStyle = ghost ? GHOST_RING : color
  ctx.strokeStyle = colors.ink
  ctx.lineWidth = Math.max(1, px / 48)
  ctx.beginPath()
  ctx.ellipse(px / 2, px * L.ringCy, px * L.ringRx, px * L.ringRy, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  const side = px * L.spriteScale
  ctx.imageSmoothingEnabled = false
  ctx.globalAlpha = ghost ? 0.4 : 1
  if (ghost) ctx.filter = 'grayscale(1)'
  ctx.drawImage(img, (px - side) / 2, 0, side, side)
  scene.textures.addCanvas(key, canvas)
  return key
}
