import { createCanvas, loadImage } from '@napi-rs/canvas'
import type { IngestBlock } from './types.ts'

/** Draws block bboxes and ids on top of a slide PNG; returns a PNG buffer. */
export async function drawDebugOverlay(png: Buffer, blocks: IngestBlock[]): Promise<Buffer> {
  const img = await loadImage(png)
  const canvas = createCanvas(img.width, img.height)
  const ctx = canvas.getContext('2d')
  ctx.drawImage(img, 0, 0)
  ctx.lineWidth = 2
  ctx.font = '14px sans-serif'
  for (const b of blocks) {
    const [x, y, w, h] = b.bbox
    const px = x * img.width
    const py = y * img.height
    ctx.strokeStyle = '#e11d48'
    ctx.strokeRect(px, py, w * img.width, h * img.height)
    const label = b.id.replace(/^p\d+-/, '')
    const tw = ctx.measureText(label).width
    ctx.fillStyle = '#e11d48'
    ctx.fillRect(px, Math.max(0, py - 18), tw + 6, 18)
    ctx.fillStyle = '#ffffff'
    ctx.fillText(label, px + 3, Math.max(0, py - 18) + 14)
  }
  return canvas.toBuffer('image/png')
}
