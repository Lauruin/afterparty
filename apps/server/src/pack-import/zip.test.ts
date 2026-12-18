import { deflateRawSync } from 'node:zlib'
import { strToU8, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { HttpError } from '../http-util.ts'
import { MAX_ZIP_BYTES, MAX_ZIP_ENTRIES, readImportZip } from './zip.ts'

type RawEntry = { name: string; data: Buffer; size: number; flags?: number; offset?: number }

/** A deflate zip written by hand, so sizes, flags and offsets can lie. */
function rawZip(entries: RawEntry[]): Buffer {
  const parts: Buffer[] = []
  const directory: Buffer[] = []
  let at = 0
  for (const e of entries) {
    const name = Buffer.from(e.name)
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(e.flags ?? 0, 6)
    local.writeUInt16LE(8, 8)
    local.writeUInt32LE(e.data.length, 18)
    local.writeUInt32LE(e.size, 22)
    local.writeUInt16LE(name.length, 26)
    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(20, 4)
    central.writeUInt16LE(20, 6)
    central.writeUInt16LE(e.flags ?? 0, 8)
    central.writeUInt16LE(8, 10)
    central.writeUInt32LE(e.data.length, 20)
    central.writeUInt32LE(e.size, 24)
    central.writeUInt16LE(name.length, 28)
    central.writeUInt32LE(e.offset ?? at, 42)
    parts.push(local, name, e.data)
    directory.push(central, name)
    at += 30 + name.length + e.data.length
  }
  const dir = Buffer.concat(directory)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(entries.length, 8)
  end.writeUInt16LE(entries.length, 10)
  end.writeUInt32LE(dir.length, 12)
  end.writeUInt32LE(at, 16)
  return Buffer.concat([...parts, dir, end])
}

/** One fixed-Huffman deflate block: a literal, then `n` copies of (length 258, distance 1). */
function fixedHuffmanBomb(n: number): Buffer {
  const out: number[] = []
  let acc = 0
  let bits = 0
  const put = (v: number, len: number) => {
    acc |= v << bits
    bits += len
    while (bits >= 8) {
      out.push(acc & 255)
      acc >>>= 8
      bits -= 8
    }
  }
  // Huffman codes go most significant bit first.
  const code = (c: number, len: number) => {
    let r = 0
    for (let i = 0; i < len; i++) r |= ((c >> i) & 1) << (len - 1 - i)
    put(r, len)
  }
  put(1, 1) // final block
  put(1, 2) // fixed Huffman
  code(0x30 + 0x5b, 8) // literal "["
  for (let i = 0; i < n; i++) {
    code(0xc5, 8) // length 258
    code(0, 5) // distance 1
  }
  code(0, 7) // end of block
  if (bits > 0) out.push(acc & 255)
  return Buffer.from(out)
}

const status = (fn: () => unknown): number | null => {
  try {
    fn()
    return null
  } catch (e) {
    return e instanceof HttpError ? e.status : -1
  }
}

describe('readImportZip', () => {
  it('returns JSON entries and skips folders and other files', () => {
    const zip = zipSync({
      'deck/': {},
      'deck/pack.json': strToU8('{"a":1}'),
      'deck/items/mcq.json': strToU8('[]'),
      'deck/slides/001.png': new Uint8Array(10),
      '__MACOSX/deck/._pack.json': strToU8('x'),
    })
    const out = readImportZip(zip)
    expect(out.files.map((f) => f.name).sort()).toEqual(['deck/items/mcq.json', 'deck/pack.json'])
    expect(out.files.find((f) => f.name === 'deck/pack.json')?.text).toBe('{"a":1}')
    expect(out.skipped.sort()).toEqual(['__MACOSX/deck/._pack.json', 'deck/slides/001.png'])
  })

  it('treats traversing entry names as names only', () => {
    const zip = zipSync({
      '../../evil/pack.json': strToU8('{}'),
      '/abs/items/term.json': strToU8('[]'),
      '..\\..\\items\\bluff.json': strToU8('[]'),
    })
    expect(
      readImportZip(zip)
        .files.map((f) => f.name)
        .sort(),
    ).toEqual(['../../evil/pack.json', '..\\..\\items\\bluff.json', '/abs/items/term.json'])
  })

  it('refuses too many entries before inflating', () => {
    const many: Record<string, Uint8Array> = {}
    for (let i = 0; i <= MAX_ZIP_ENTRIES; i++) many[`f${i}.txt`] = new Uint8Array(1)
    expect(status(() => readImportZip(zipSync(many)))).toBe(413)
  })

  it('refuses a zip bomb from its directory sizes', () => {
    // 4 MB of zeros deflate to a few KB.
    const bomb = zipSync({ 'items/mcq.json': new Uint8Array(4 * 1024 * 1024) }, { level: 9 })
    expect(bomb.length).toBeLessThan(64 * 1024)
    expect(status(() => readImportZip(bomb))).toBe(413)
    const wide: Record<string, Uint8Array> = {}
    for (let i = 0; i < 12; i++) wide[`d${i}/items/mcq.json`] = new Uint8Array(2.5 * 1024 * 1024)
    expect(status(() => readImportZip(zipSync(wide, { level: 9 })))).toBe(413)
  })

  it('refuses a lying size header without inflating the payload', () => {
    const zip = zipSync({ 'pack.json': new Uint8Array(200_000).fill(0x20) }, { level: 9 })
    // Patch the central directory's uncompressed size to 10 bytes.
    const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength)
    for (let i = zip.length - 22; i >= 0; i--) {
      if (view.getUint32(i, true) === 0x02014b50) {
        view.setUint32(i + 24, 10, true)
        break
      }
    }
    expect(status(() => readImportZip(zip))).toBe(413)
  })

  it('stops a single-block deflate bomb early (no long CPU work)', () => {
    // 4 entries of 2.9 MB fixed-Huffman data that would each inflate to about 600 MB while
    // declaring 2.9 MB: an inflater that ignores the declared size runs for seconds.
    const data = fixedHuffmanBomb(Math.floor((2.9 * 1024 * 1024 * 8) / 13))
    const zip = rawZip(
      ['mcq', 'truefalse', 'term', 'bluff'].map((t) => ({
        name: `items/${t}.json`,
        data,
        size: data.length,
      })),
    )
    expect(zip.length).toBeLessThan(MAX_ZIP_BYTES)
    const t = performance.now()
    expect(status(() => readImportZip(zip))).toBe(413)
    expect(performance.now() - t).toBeLessThan(1000)
  })

  it('keeps a name listed twice twice, so the import can report it', () => {
    const one = deflateRawSync(Buffer.from('{"a":1}'))
    const two = deflateRawSync(Buffer.from('{"a":2}'))
    const zip = rawZip([
      { name: 'pack.json', data: one, size: 7 },
      { name: 'pack.json', data: two, size: 7 },
    ])
    expect(readImportZip(zip).files).toEqual([
      { name: 'pack.json', text: '{"a":1}' },
      { name: 'pack.json', text: '{"a":2}' },
    ])
  })

  it('skips encrypted entries and refuses zip64 markers and broken offsets', () => {
    const data = deflateRawSync(Buffer.from('[]'))
    expect(
      readImportZip(rawZip([{ name: 'items/mcq.json', data, size: 2, flags: 1 }])).skipped,
    ).toEqual(['items/mcq.json'])
    const zip64 = rawZip([{ name: 'items/mcq.json', data, size: 0xffffffff }])
    expect(status(() => readImportZip(zip64))).toBe(415)
    const broken = rawZip([{ name: 'items/mcq.json', data, size: 2, offset: 1_000_000 }])
    expect(status(() => readImportZip(broken))).toBe(415)
  })

  it('refuses bodies that are not zips', () => {
    expect(status(() => readImportZip(strToU8('{"files": []}')))).toBe(415)
    expect(status(() => readImportZip(strToU8(`PK${'x'.repeat(40)}`)))).toBe(415)
  })
})
