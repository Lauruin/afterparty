import { inflateSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { bytesToBase64 } from './base64.ts'
import { FRAME_PREFIX, MAX_FRAME_CHARS, SPRITE_SIZES } from './constants.ts'
import { spritePackSchema } from './pack.ts'
import { BLANK_FRAME_PNG, encodePng, encodePngDataUrl } from './png.ts'

describe('bytesToBase64', () => {
  it('matches Buffer for all padding cases', () => {
    for (let n = 0; n < 10; n++) {
      const bytes = Uint8Array.from({ length: n }, (_, i) => (i * 37 + 11) & 255)
      expect(bytesToBase64(bytes)).toBe(Buffer.from(bytes).toString('base64'))
    }
  })
})

describe('encodePng', () => {
  it('writes a decodable PNG', () => {
    const w = 3
    const h = 2
    const px = new Uint8ClampedArray(w * h * 4).map((_, i) => (i * 13) & 255)
    const png = encodePng(px, w, h)
    expect([...png.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10])
    const view = new DataView(png.buffer)
    expect(view.getUint32(16)).toBe(w)
    expect(view.getUint32(20)).toBe(h)
    expect(png[24]).toBe(8)
    expect(png[25]).toBe(6)
    // find IDAT and inflate it
    let off = 8
    let idat: Uint8Array | null = null
    const types: string[] = []
    while (off < png.length) {
      const len = view.getUint32(off)
      const type = String.fromCharCode(...png.subarray(off + 4, off + 8))
      types.push(type)
      if (type === 'IDAT') idat = png.subarray(off + 8, off + 8 + len)
      off += 12 + len
    }
    expect(types).toEqual(['IHDR', 'IDAT', 'IEND'])
    const raw = inflateSync(idat as Uint8Array)
    expect(raw.length).toBe(h * (w * 4 + 1))
    expect(raw[0]).toBe(0)
    expect([...raw.subarray(1, 1 + w * 4)]).toEqual([...px.subarray(0, w * 4)])
    expect([...raw.subarray(2 + w * 4)]).toEqual([...px.subarray(w * 4)])
  })

  it('splits large images into several stored blocks', () => {
    const w = 200
    const h = 100 // 80_100 raw bytes > 65_535
    const px = new Uint8ClampedArray(w * h * 4).map((_, i) => i & 255)
    const png = encodePng(px, w, h)
    const view = new DataView(png.buffer)
    const len = view.getUint32(33)
    const raw = inflateSync(png.subarray(41, 41 + len))
    expect(raw.length).toBe(h * (w * 4 + 1))
  })

  it('rejects bad dimensions or data length', () => {
    expect(() => encodePng(new Uint8ClampedArray(4), 2, 1)).toThrow(RangeError)
    expect(() => encodePng(new Uint8ClampedArray(0), 0, 0)).toThrow(RangeError)
  })

  it('has a correct CRC for the known 1x1 transparent PNG', () => {
    const url = encodePngDataUrl(new Uint8ClampedArray(4), 1, 1)
    const bytes = Buffer.from(url.slice(FRAME_PREFIX.length), 'base64')
    // IHDR CRC of a 1x1 RGBA 8-bit image is well known: 1f 15 c4 89
    expect(bytes.subarray(29, 33).toString('hex')).toBe('1f15c489')
  })
})

describe('BLANK_FRAME_PNG', () => {
  it('is a valid frame within the size limit for every size', () => {
    for (const size of SPRITE_SIZES) {
      const frame = BLANK_FRAME_PNG(size)
      expect(frame.startsWith(FRAME_PREFIX)).toBe(true)
      expect(frame.length).toBeLessThanOrEqual(MAX_FRAME_CHARS)
      const r = spritePackSchema.safeParse({
        version: 1,
        id: 'x',
        name: 'x',
        size,
        fps: 6,
        animations: { idle: [frame] },
      })
      expect(r.success).toBe(true)
    }
  })

  it('a worst-case 64x64 frame stays within the limit', () => {
    const px = new Uint8ClampedArray(64 * 64 * 4).map((_, i) => (i * 7919) & 255)
    expect(encodePngDataUrl(px, 64, 64).length).toBeLessThanOrEqual(MAX_FRAME_CHARS)
  })
})
