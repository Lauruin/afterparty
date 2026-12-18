import {
  encodePngDataUrl,
  MAX_FRAMES,
  SPRITE_ANIMATIONS,
  type SpriteAnimation,
  type SpritePack,
} from '@afterparty/sprites'
import { createDoc, type EditorDoc } from './editor-state.ts'

/** Decoded pixel buffers of a pack, per animation (same order as `pack.animations`). */
export type DecodedFrames = Partial<Record<SpriteAnimation, Uint8ClampedArray[]>>

/** Frame buffers are immutable once created, so one encoding per buffer is enough. */
const encoded = new WeakMap<Uint8ClampedArray, string>()

export function encodeFrame(data: Uint8ClampedArray, size: number): string {
  const hit = encoded.get(data)
  if (hit) return hit
  // The pure encoder of @afterparty/sprites (no canvas): saving also works off the main thread.
  const url = encodePngDataUrl(data, size, size)
  encoded.set(data, url)
  return url
}

/** Editor document -> pack JSON (the body of `PUT /api/sprites/:id`). */
export function docToPack(doc: EditorDoc): SpritePack {
  const animations: SpritePack['animations'] = {
    idle: doc.frames.idle.slice(0, MAX_FRAMES).map((f) => encodeFrame(f.data, doc.size)),
  }
  for (const anim of SPRITE_ANIMATIONS) {
    if (anim === 'idle') continue
    const frames = doc.frames[anim]
    if (frames.length > 0) {
      animations[anim] = frames.slice(0, MAX_FRAMES).map((f) => encodeFrame(f.data, doc.size))
    }
  }
  return {
    version: 1,
    id: doc.id,
    name: doc.name,
    size: doc.size,
    fps: doc.fps,
    animations,
  }
}

/** Pack + its decoded frame buffers -> editor document. */
export function packToDoc(pack: SpritePack, decoded: DecodedFrames): EditorDoc {
  const buffers: DecodedFrames = {}
  for (const anim of SPRITE_ANIMATIONS) {
    const list = decoded[anim]
    if (list && list.length > 0) buffers[anim] = list
  }
  const doc = createDoc({ id: pack.id, name: pack.name, size: pack.size, fps: pack.fps }, buffers)
  // Remember the encoding of what the server sent so an untouched frame is not encoded again.
  for (const anim of SPRITE_ANIMATIONS) {
    doc.frames[anim].forEach((f, i) => {
      const src = pack.animations[anim]?.[i]
      if (src) encoded.set(f.data, src)
    })
  }
  return doc
}
