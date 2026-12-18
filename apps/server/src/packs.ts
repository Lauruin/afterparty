import { existsSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import {
  ITEM_TYPES,
  type ItemType,
  loadPack,
  PackLoadError,
  type PackRuntime,
  SLUG_RE,
} from '@afterparty/pack-schema'

export { SLUG_RE }

const SLIDE_FILE_RE = /^[A-Za-z0-9_-]{1,64}\.(png|webp|jpg|jpeg)$/

export type PackSummary =
  | {
      slug: string
      title: string
      language: string
      itemCounts: Partial<Record<ItemType, number>>
      disabledCount: number
      /** Number of slides (pages) in the deck, for the Studio slide filter. */
      slideCount: number
      updatedAt: string
    }
  | { slug: string; error: string; updatedAt: string }

/** Latest mtime (ms) of the files `loadPack` reads. */
function packMtime(dir: string): number {
  let max = 0
  const consider = (p: string) => {
    if (existsSync(p)) max = Math.max(max, statSync(p).mtimeMs)
  }
  for (const f of ['ingest.json', 'pack.json', 'overrides.json']) consider(join(dir, f))
  const items = join(dir, 'items')
  if (existsSync(items)) {
    consider(items)
    for (const f of readdirSync(items)) if (f.endsWith('.json')) consider(join(items, f))
  }
  return max
}

type CacheEntry = { mtime: number; pack: PackRuntime } | { mtime: number; error: PackLoadError }

/**
 * Packs under one directory (architecture §11): `<packsDir>/<slug>/`. Loaded only through
 * `loadPack` from @afterparty/pack-schema and cached in memory with an mtime check.
 * Pack directories may be symlinks.
 */
export class PackStore {
  private readonly cache = new Map<string, CacheEntry>()

  constructor(readonly packsDir: string) {}

  dirOf(slug: string): string | null {
    if (!SLUG_RE.test(slug)) return null
    const dir = join(this.packsDir, slug)
    try {
      return statSync(dir).isDirectory() ? dir : null
    } catch {
      return null
    }
  }

  slugs(): string[] {
    if (!existsSync(this.packsDir)) return []
    return readdirSync(this.packsDir)
      .filter(
        (name) => this.dirOf(name) !== null && existsSync(join(this.packsDir, name, 'pack.json')),
      )
      .sort()
  }

  private entry(slug: string): CacheEntry | null {
    const dir = this.dirOf(slug)
    if (!dir) return null
    const mtime = packMtime(dir)
    const cached = this.cache.get(slug)
    if (cached && cached.mtime === mtime) return cached
    let entry: CacheEntry
    try {
      entry = { mtime, pack: loadPack(dir) }
    } catch (e) {
      if (!(e instanceof PackLoadError)) throw e
      entry = { mtime, error: e }
    }
    this.cache.set(slug, entry)
    return entry
  }

  /** The pack, `null` if no such pack; throws `PackLoadError` if it is invalid. */
  get(slug: string): PackRuntime | null {
    const e = this.entry(slug)
    if (!e) return null
    if ('error' in e) throw e.error
    return e.pack
  }

  updatedAt(slug: string): string | null {
    const e = this.entry(slug)
    return e ? new Date(e.mtime).toISOString() : null
  }

  list(): PackSummary[] {
    const out: PackSummary[] = []
    for (const slug of this.slugs()) {
      const e = this.entry(slug)
      if (!e) continue
      const updatedAt = new Date(e.mtime).toISOString()
      if ('error' in e) {
        out.push({ slug, error: `${e.error.issues.length} error(s)`, updatedAt })
        continue
      }
      const itemCounts: Partial<Record<ItemType, number>> = {}
      for (const type of ITEM_TYPES) {
        const n = e.pack.items.filter((i) => i.type === type).length
        if (n > 0) itemCounts[type] = n
      }
      out.push({
        slug,
        title: e.pack.pack.meta.title,
        language: e.pack.pack.meta.language,
        itemCounts,
        disabledCount: e.pack.disabledItems.length,
        slideCount: e.pack.ingest.pages.length,
        updatedAt,
      })
    }
    return out
  }

  /** Absolute path of a slide image, or null (bad slug, bad file name, missing file). */
  slidePath(slug: string, file: string): string | null {
    if (!SLIDE_FILE_RE.test(file)) return null
    const dir = this.dirOf(slug)
    if (!dir) return null
    const path = join(dir, 'slides', file)
    try {
      return statSync(path).isFile() ? path : null
    } catch {
      return null
    }
  }
}
