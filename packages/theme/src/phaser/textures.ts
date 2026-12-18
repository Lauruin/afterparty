import type Phaser from 'phaser'
import { drawPaths, type SketchPath } from '../rough.ts'
import { getActiveSpritePack } from '../sprites/active-pack.ts'
import { ensureSpriteTexture } from '../sprites/texture.ts'
import { figurePaths } from '../stickman/draw.ts'
import { type Avatar, POSES, type PoseName } from '../stickman/skeleton.ts'
import { getActiveTheme } from '../themes/active-theme.ts'

/** Rough.js drawings are rendered to canvas textures once and cached by key (T2.1). */
export function ensureSketchTexture(
  scene: Phaser.Scene,
  key: string,
  width: number,
  height: number,
  paths: readonly SketchPath[],
  /** Drawing units → texture pixels. */
  scale = 1,
): string {
  if (scene.textures.exists(key)) return key
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(width * scale)
  canvas.height = Math.ceil(height * scale)
  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.scale(scale, scale)
    drawPaths(ctx, paths)
  }
  scene.textures.addCanvas(key, canvas)
  return key
}

export function figureTextureKey(
  avatar: Avatar,
  pose: PoseName,
  ghost: boolean,
  frame = 0,
): string {
  // The theme is part of the key: crisp and rough figures differ (T7.17).
  return `fig:${getActiveTheme().id}:${avatar.color}:${avatar.accessory}:${pose}:${ghost ? 'g' : 'n'}:${frame}`
}

/**
 * Stick figure texture (120×120 drawing units incl. margin for accessories) at `px` pixels.
 * `frame` selects one of a few rough seeds for line boil.
 */
export function ensureFigureTexture(
  scene: Phaser.Scene,
  avatar: Avatar,
  pose: PoseName,
  opts: { ghost?: boolean; px?: number; frame?: number } = {},
): string {
  const ghost = opts.ghost ?? false
  const frame = opts.frame ?? 0
  // Active sprite pack: its frame texture, or (frame not decoded yet) the stick figure below.
  const pack = getActiveSpritePack()
  if (pack) {
    const spriteKey = ensureSpriteTexture(scene, pack, avatar.color, pose, opts)
    if (spriteKey) return spriteKey
  }
  const key = figureTextureKey(avatar, pose, ghost, frame)
  if (scene.textures.exists(key)) return key
  const px = opts.px ?? 96
  const paths = figurePaths(POSES[pose], avatar, { ghost, seed: 11 + frame })
  const canvas = document.createElement('canvas')
  canvas.width = px
  canvas.height = px
  const ctx = canvas.getContext('2d')
  if (ctx) {
    const s = px / 120
    ctx.scale(s, s)
    ctx.translate(10, 10)
    drawPaths(ctx, paths)
  }
  scene.textures.addCanvas(key, canvas)
  return key
}
