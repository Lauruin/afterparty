import type { SpritePack } from '@afterparty/sprites'
import { SPRITE_ANIMATIONS } from '@afterparty/sprites'
import { type DecodedFrames, packToDoc } from './doc-convert.ts'
import type { EditorDoc } from './editor-state.ts'

/** DOM-only: PNG data URL -> RGBA buffer through an `<img>` and a canvas. Encoding is pure (doc-convert.ts). */
export function decodeFrame(src: string, size: number): Promise<Uint8ClampedArray> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      const canvas = document.createElement('canvas')
      canvas.width = size
      canvas.height = size
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      if (!ctx) {
        reject(new Error('Canvas is not available'))
        return
      }
      ctx.imageSmoothingEnabled = false
      ctx.drawImage(img, 0, 0, size, size)
      resolve(new Uint8ClampedArray(ctx.getImageData(0, 0, size, size).data))
    }
    img.onerror = () => reject(new Error('Could not read a sprite frame'))
    img.src = src
  })
}

/** Pack from the server (or a draft) -> editor document with decoded pixel buffers. */
export async function decodePack(pack: SpritePack): Promise<EditorDoc> {
  const decoded: DecodedFrames = {}
  for (const anim of SPRITE_ANIMATIONS) {
    const frames = pack.animations[anim]
    if (frames) decoded[anim] = await Promise.all(frames.map((src) => decodeFrame(src, pack.size)))
  }
  return packToDoc(pack, decoded)
}
