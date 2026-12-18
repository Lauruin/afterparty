import { chmod, link, mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, posix, resolve, sep } from 'node:path'
import { promisify } from 'node:util'
import { gunzip } from 'node:zlib'
import { unzipSync } from 'fflate'

export type ArchiveEntry =
  | { type: 'file'; path: string; mode: number; data: Uint8Array }
  | { type: 'dir'; path: string }
  | { type: 'symlink'; path: string; target: string }
  | { type: 'hardlink'; path: string; target: string }

const BLOCK = 512
const decoder = new TextDecoder()

function str(buf: Uint8Array, start: number, len: number): string {
  const slice = buf.subarray(start, start + len)
  const end = slice.indexOf(0)
  return decoder.decode(end >= 0 ? slice.subarray(0, end) : slice)
}

function octal(buf: Uint8Array, start: number, len: number): number {
  if ((buf[start] ?? 0) & 0x80) {
    // GNU base-256 for big values
    let n = 0
    for (let i = start + 1; i < start + len; i++) n = n * 256 + (buf[i] ?? 0)
    return n
  }
  const s = str(buf, start, len).trim()
  const n = s === '' ? 0 : Number.parseInt(s, 8)
  if (!Number.isFinite(n) || n < 0) throw new Error('corrupt tar header')
  return n
}

/** pax extended header records `"<len> key=value\n"` → the keys we use. */
function parsePax(data: Uint8Array): Record<string, string> {
  const out: Record<string, string> = {}
  for (const line of decoder.decode(data).split('\n')) {
    const m = /^\d+ ([^=]+)=(.*)$/.exec(line)
    if (m?.[1]) out[m[1]] = m[2] ?? ''
  }
  return out
}

/** Reads a POSIX/GNU tar (ustar, pax and GNU long names). Throws on a truncated archive. */
export function parseTar(buf: Uint8Array): ArchiveEntry[] {
  const out: ArchiveEntry[] = []
  let longName: string | null = null
  let longLink: string | null = null
  let off = 0
  while (off + BLOCK <= buf.length) {
    const h = buf.subarray(off, off + BLOCK)
    if (h.every((b) => b === 0)) break
    const size = octal(h, 124, 12)
    const type = String.fromCharCode(h[156] ?? 0)
    const dataStart = off + BLOCK
    if (dataStart + size > buf.length) throw new Error('truncated tar archive')
    const data = buf.subarray(dataStart, dataStart + size)
    off = dataStart + Math.ceil(size / BLOCK) * BLOCK
    const magic = str(h, 257, 6)
    const prefix = magic.startsWith('ustar') ? str(h, 345, 155) : ''
    const name = longName ?? (prefix ? `${prefix}/${str(h, 0, 100)}` : str(h, 0, 100))
    const link = longLink ?? str(h, 157, 100)
    if (type === 'L' || type === 'K') {
      const v = str(data, 0, data.length)
      if (type === 'L') longName = v
      else longLink = v
      continue
    }
    if (type === 'x') {
      const pax = parsePax(data)
      if (pax.path) longName = pax.path
      if (pax.linkpath) longLink = pax.linkpath
      continue
    }
    longName = null
    longLink = null
    if (type === 'g') continue
    if (type === '0' || type === '\0' || type === '7') {
      out.push({ type: 'file', path: name, mode: octal(h, 100, 8), data })
    } else if (type === '5') out.push({ type: 'dir', path: name })
    else if (type === '2') out.push({ type: 'symlink', path: name, target: link })
    else if (type === '1') out.push({ type: 'hardlink', path: name, target: link })
    // devices, fifos and other types are skipped
  }
  return out
}

/** A relative path inside the archive root, or null for absolute paths and `..` escapes. */
export function safeRelPath(p: string): string | null {
  const s = p.replace(/\\/g, '/')
  if (s.startsWith('/') || /^[A-Za-z]:/.test(s)) return null
  const norm = posix.normalize(s).replace(/\/+$/, '')
  if (norm === '' || norm === '.' || norm.split('/').includes('..')) return null
  return norm
}

function inside(root: string, path: string): boolean {
  return path === root || path.startsWith(root + sep)
}

/**
 * Archive path of the file a link points to, following link chains inside the archive; null
 * when it leaves the root, loops or ends at no regular file. Purely in archive space.
 */
export function linkTarget(
  rel: string,
  links: ReadonlyMap<string, string>,
  files: ReadonlyMap<string, Uint8Array>,
): string | null {
  let at = rel
  for (let hop = 0; hop < 16; hop++) {
    const target = links.get(at)
    if (target === undefined) return files.has(at) ? at : null
    const next = safeRelPath(posix.join(posix.dirname(at), target.replace(/\\/g, '/')))
    if (!next) return null
    at = next
  }
  return null
}

/**
 * Writes entries below `destDir`. Entries with unsafe paths are skipped. No symlink is ever
 * created: a symlink or hardlink to a file of the archive becomes a hard link (or a copy) of that
 * file, others are skipped. With no links on disk, every path stays inside the root even for a
 * hostile archive (a chain like `a -> .`, `a/b -> ..`, `b/evil`). File modes keep only the rwx
 * bits (no setuid).
 */
export async function writeEntries(entries: ArchiveEntry[], destDir: string): Promise<void> {
  const root = resolve(destDir)
  await mkdir(root, { recursive: true })
  const files = new Map<string, Uint8Array>()
  const links = new Map<string, string>()
  const target = (rel: string) => {
    const full = resolve(root, rel)
    return inside(root, full) && full !== root ? full : null
  }
  for (const e of entries) {
    const rel = safeRelPath(e.path)
    const full = rel ? target(rel) : null
    if (!rel || !full) continue
    if (e.type === 'dir') {
      await mkdir(full, { recursive: true })
    } else if (e.type === 'file') {
      await mkdir(dirname(full), { recursive: true })
      await writeFile(full, e.data)
      await chmod(full, (e.mode & 0o777) | 0o600)
      files.set(rel, e.data)
      links.delete(rel)
    } else if (e.type === 'symlink') {
      links.set(rel, e.target)
    } else {
      // tar hardlink targets are archive paths from the root, not relative to the link
      const t = safeRelPath(e.target)
      if (t) links.set(rel, posix.relative(posix.dirname(rel), t))
    }
  }
  for (const rel of links.keys()) {
    const src = linkTarget(rel, links, files)
    const full = target(rel)
    if (!src || !full || files.has(rel)) continue
    await mkdir(dirname(full), { recursive: true })
    const data = files.get(src) ?? new Uint8Array()
    // A hard link saves the disk space of big .so files; a copy where links are not possible.
    await link(resolve(root, src), full).catch(() => writeFile(full, data).catch(() => {}))
  }
}

/** Unpacks a downloaded `.tar.gz` (node:zlib + our tar reader) or `.zip` (fflate). */
export async function extractArchive(
  file: string,
  kind: 'tar.gz' | 'zip',
  destDir: string,
): Promise<void> {
  const buf = await readFile(file)
  const entries: ArchiveEntry[] =
    kind === 'zip'
      ? Object.entries(unzipSync(buf)).map(
          ([path, data]): ArchiveEntry =>
            path.endsWith('/') ? { type: 'dir', path } : { type: 'file', path, mode: 0o755, data },
        )
      : parseTar(await promisify(gunzip)(buf))
  await writeEntries(entries, destDir)
}

/** Finds `name` below `dir` (breadth first, at most 4 levels deep). */
export async function findFile(dir: string, name: string, depth = 4): Promise<string | null> {
  let level = [resolve(dir)]
  for (let d = 0; d <= depth && level.length > 0; d++) {
    const next: string[] = []
    for (const p of level) {
      const list = await readdir(p, { withFileTypes: true }).catch(() => [])
      for (const e of list) {
        if (e.isFile() && e.name === name) return resolve(p, e.name)
        if (e.isDirectory()) next.push(resolve(p, e.name))
      }
    }
    level = next
  }
  return null
}
