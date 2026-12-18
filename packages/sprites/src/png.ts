import { bytesToBase64 } from './base64.ts'
import { FRAME_PREFIX } from './constants.ts'

const CRC_TABLE: Uint32Array = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  return table
})()

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff
  for (const b of bytes) c = (CRC_TABLE[(c ^ b) & 0xff] ?? 0) ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function adler32(bytes: Uint8Array): number {
  let a = 1
  let b = 0
  for (const v of bytes) {
    a = (a + v) % 65521
    b = (b + a) % 65521
  }
  return ((b << 16) | a) >>> 0
}

function u32(n: number): number[] {
  return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const body = new Uint8Array(4 + data.length)
  for (let i = 0; i < 4; i++) body[i] = type.charCodeAt(i)
  body.set(data, 4)
  const out = new Uint8Array(8 + data.length + 4)
  out.set(u32(data.length), 0)
  out.set(body, 4)
  out.set(u32(crc32(body)), 8 + data.length)
  return out
}

/** zlib stream made of "stored" (uncompressed) deflate blocks: valid PNG, no compressor needed. */
function zlibStored(raw: Uint8Array): Uint8Array {
  const MAX = 65535
  const blocks = Math.max(1, Math.ceil(raw.length / MAX))
  const out = new Uint8Array(2 + raw.length + blocks * 5 + 4)
  out[0] = 0x78
  out[1] = 0x01
  let o = 2
  for (let i = 0; i < blocks; i++) {
    const part = raw.subarray(i * MAX, (i + 1) * MAX)
    out[o++] = i === blocks - 1 ? 1 : 0
    out[o++] = part.length & 255
    out[o++] = (part.length >>> 8) & 255
    out[o++] = ~part.length & 255
    out[o++] = (~part.length >>> 8) & 255
    out.set(part, o)
    o += part.length
  }
  out.set(u32(adler32(raw)), o)
  return out
}

/** Encode RGBA pixels (8 bit, non-interlaced, row-major) as a PNG file. */
export function encodePng(data: Uint8ClampedArray, width: number, height: number): Uint8Array {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) {
    throw new RangeError('PNG size must be positive integers')
  }
  if (data.length !== width * height * 4) {
    throw new RangeError('PNG data length must be width * height * 4')
  }
  const stride = width * 4
  const raw = new Uint8Array(height * (stride + 1))
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0 // filter: none
    raw.set(data.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1)
  }
  const ihdr = new Uint8Array([...u32(width), ...u32(height), 8, 6, 0, 0, 0])
  const parts = [
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlibStored(raw)),
    chunk('IEND', new Uint8Array(0)),
  ]
  const out = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0))
  let o = 0
  for (const p of parts) {
    out.set(p, o)
    o += p.length
  }
  return out
}

/** RGBA pixels to a `data:image/png;base64,...` string (a frame). */
export function encodePngDataUrl(data: Uint8ClampedArray, width: number, height: number): string {
  return FRAME_PREFIX + bytesToBase64(encodePng(data, width, height))
}

/** A fully transparent size x size frame as a PNG data URL. */
export function BLANK_FRAME_PNG(size: number): string {
  return encodePngDataUrl(new Uint8ClampedArray(size * size * 4), size, size)
}
