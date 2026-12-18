import { inflateRawSync } from 'node:zlib'
import { HttpError } from '../http-util.ts'
import { classifyName, MAX_FILE_BYTES, type SentFile } from './files.ts'

/** Largest zip body. */
export const MAX_ZIP_BYTES = 12 * 1024 * 1024
/** Most entries (files and folders) a zip may list. */
export const MAX_ZIP_ENTRIES = 80
/** Most bytes all extracted entries may inflate to. */
export const MAX_ZIP_INFLATED = 24 * 1024 * 1024

const EOCD_SIG = 0x06054b50
const CENTRAL_SIG = 0x02014b50
const LOCAL_SIG = 0x04034b50
const ZIP64_MARK = 0xffffffff
const FLAG_ENCRYPTED = 1
const FLAG_UTF8 = 0x800
const STORED = 0
const DEFLATE = 8

export type ZipFiles = { files: SentFile[]; skipped: string[] }

/** One central-directory entry: what the zip says about a file, before anything is read. */
type Entry = {
  name: string
  flags: number
  method: number
  compressed: number
  size: number
  localOffset: number
}

const unreadable = () => new HttpError(415, 'the zip file cannot be read')

/** Offset of the end-of-central-directory record (it may be followed by a comment). */
function findEnd(buf: Buffer): number {
  const stop = Math.max(0, buf.length - 22 - 0xffff)
  for (let i = buf.length - 22; i >= stop; i--) {
    if (buf.readUInt32LE(i) === EOCD_SIG) return i
  }
  throw unreadable()
}

/** The central directory, with the entry count checked first. Zip64 zips are not needed here. */
function readDirectory(buf: Buffer): Entry[] {
  const end = findEnd(buf)
  const count = buf.readUInt16LE(end + 10)
  if (count > MAX_ZIP_ENTRIES) {
    throw new HttpError(413, `the zip has more than ${MAX_ZIP_ENTRIES} entries`)
  }
  let p = buf.readUInt32LE(end + 16)
  if (p === ZIP64_MARK || count === 0xffff) throw unreadable()
  const entries: Entry[] = []
  for (let i = 0; i < count; i++) {
    if (p + 46 > end || buf.readUInt32LE(p) !== CENTRAL_SIG) throw unreadable()
    const flags = buf.readUInt16LE(p + 8)
    const nameLength = buf.readUInt16LE(p + 28)
    const next = p + 46 + nameLength + buf.readUInt16LE(p + 30) + buf.readUInt16LE(p + 32)
    if (next > end) throw unreadable()
    const rawName = buf.subarray(p + 46, p + 46 + nameLength)
    entries.push({
      name: rawName.toString(flags & FLAG_UTF8 ? 'utf8' : 'latin1'),
      flags,
      method: buf.readUInt16LE(p + 10),
      compressed: buf.readUInt32LE(p + 20),
      size: buf.readUInt32LE(p + 24),
      localOffset: buf.readUInt32LE(p + 42),
    })
    p = next
  }
  return entries
}

/** The bytes of one entry, inflated to at most its declared size. */
function readEntry(buf: Buffer, e: Entry): Buffer {
  const at = e.localOffset
  if (at + 30 > buf.length || buf.readUInt32LE(at) !== LOCAL_SIG) throw unreadable()
  const start = at + 30 + buf.readUInt16LE(at + 26) + buf.readUInt16LE(at + 28)
  if (start + e.compressed > buf.length) throw unreadable()
  const data = buf.subarray(start, start + e.compressed)
  if (e.method === STORED) {
    if (e.compressed !== e.size) throw unreadable()
    return Buffer.from(data)
  }
  if (e.size === 0) return Buffer.alloc(0)
  try {
    // zlib stops as soon as the output passes the declared size: a lying header costs nothing.
    return inflateRawSync(data, { maxOutputLength: e.size })
  } catch (err) {
    if ((err as { code?: unknown }).code === 'ERR_BUFFER_TOO_LARGE') {
      throw new HttpError(413, 'a file in the zip unpacks to more than its declared size')
    }
    throw unreadable()
  }
}

/**
 * The JSON files of an uploaded zip, in directory order (a name listed twice stays twice, so the
 * import reports it). The entry count and every size are checked from the zip directory before
 * anything is inflated, and each entry is inflated by zlib with its declared size as a hard cap,
 * so neither a small zip with a huge payload nor a lying header can use much memory or time.
 * Folders, non-JSON names, encrypted entries and unsupported compression are skipped.
 * Throws `HttpError` 413 (limits) or 415 (not a zip / unreadable).
 */
export function readImportZip(input: Uint8Array): ZipFiles {
  const buf = Buffer.from(input.buffer, input.byteOffset, input.byteLength)
  if (buf.length < 22 || buf[0] !== 0x50 || buf[1] !== 0x4b) {
    throw new HttpError(415, 'not a zip file')
  }
  const skipped: string[] = []
  const wanted: Entry[] = []
  let inflated = 0
  for (const e of readDirectory(buf)) {
    if (e.name.endsWith('/') || e.name.endsWith('\\')) continue
    const supported =
      (e.method === STORED || e.method === DEFLATE) && (e.flags & FLAG_ENCRYPTED) === 0
    if (classifyName(e.name).kind === 'ignored' || !supported) {
      skipped.push(e.name)
      continue
    }
    if (e.compressed === ZIP64_MARK || e.size === ZIP64_MARK) throw unreadable()
    if (Math.max(e.size, e.compressed) > MAX_FILE_BYTES) {
      throw new HttpError(413, 'a file in the zip is larger than 3 MB')
    }
    inflated += Math.max(e.size, e.compressed)
    if (inflated > MAX_ZIP_INFLATED) throw new HttpError(413, 'the zip unpacks to more than 24 MB')
    wanted.push(e)
  }
  const decoder = new TextDecoder('utf-8')
  const files = wanted.map((e) => ({ name: e.name, text: decoder.decode(readEntry(buf, e)) }))
  return { files, skipped }
}
