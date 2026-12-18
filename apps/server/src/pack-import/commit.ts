import {
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { ITEM_TYPES, type ValidationResult, validatePack } from '@afterparty/pack-schema'
import type { ImportContent } from './files.ts'

/** Prefix of staging folders in packsDir (a dot: never a valid slug, so never listed). */
export const STAGING_PREFIX = '.import-'
/** Staging folders older than this are left over from a crash and removed. */
const STALE_MS = 60 * 60 * 1000

const json = (v: unknown) => `${JSON.stringify(v, null, 2)}\n`

/** Removes leftover `.import-*` folders older than an hour (a crash mid-import). */
export function removeStaleStaging(packsDir: string, now = Date.now()): void {
  let names: string[]
  try {
    names = readdirSync(packsDir)
  } catch {
    return
  }
  for (const name of names) {
    if (!name.startsWith(STAGING_PREFIX)) continue
    const path = join(packsDir, name)
    try {
      const st = lstatSync(path)
      if (st.isDirectory() && now - st.mtimeMs > STALE_MS) rmSync(path, { recursive: true })
    } catch {
      // gone meanwhile or not removable: try again next time
    }
  }
}

/**
 * Runs `fn` with a fresh staging folder next to the packs (same file system, so the commit can
 * rename) and always removes it afterwards.
 */
export function withStaging<T>(packsDir: string, fn: (dir: string) => T): T {
  const dir = mkdtempSync(join(packsDir, STAGING_PREFIX))
  try {
    return fn(dir)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

/**
 * Writes the import into `staging` next to copies of the deck's ingest.json and overrides.json
 * and validates it with the same code as `pnpm pack:validate`.
 */
export function stageAndValidate(
  staging: string,
  deckDir: string,
  content: ImportContent,
): ValidationResult {
  const pack = join(staging, 'pack')
  mkdirSync(join(pack, 'items'), { recursive: true })
  copyFileSync(join(deckDir, 'ingest.json'), join(pack, 'ingest.json'))
  const overrides = join(deckDir, 'overrides.json')
  if (existsSync(overrides)) copyFileSync(overrides, join(pack, 'overrides.json'))
  if (content.pack !== undefined) writeFileSync(join(pack, 'pack.json'), json(content.pack))
  for (const [type, items] of content.items) {
    writeFileSync(join(pack, 'items', `${type}.json`), json(items))
  }
  return validatePack(pack)
}

/** review.md of an import (no automated review ran). */
export function importReview(date: Date): string {
  const day = date.toISOString().slice(0, 10)
  return `# Review\n\nImported from an external agent on ${day}; no automated review was run; check the items in Studio.\n`
}

/** A move done by the commit, undone in reverse order when a later step fails. */
type Move = { from: string; to: string }

function exists(path: string): boolean {
  try {
    lstatSync(path)
    return true
  } catch {
    return false
  }
}

/**
 * Moves the staged files into the pack folder: items first, pack.json last, then review.md.
 * Item files of types not imported (and any other `items/*.json`) are removed; ingest.json, slides and overrides.json are
 * never touched. Old files go to a backup folder inside `staging` until everything is in place;
 * if any step fails, every move is undone, so the pack is never left half-written.
 * Synchronous on purpose: no other request runs in between.
 */
export function commitStaged(staging: string, packDir: string, reviewMarkdown: string): void {
  const src = join(staging, 'pack')
  const backup = join(staging, 'backup')
  mkdirSync(join(backup, 'items'), { recursive: true })
  writeFileSync(join(src, 'review.md'), reviewMarkdown)
  const itemsDir = join(packDir, 'items')
  const done: Move[] = []
  const move = (from: string, to: string) => {
    renameSync(from, to)
    done.push({ from, to })
  }
  const replace = (rel: string) => {
    const target = join(packDir, rel)
    if (exists(target)) move(target, join(backup, rel))
    const staged = join(src, rel)
    if (exists(staged)) move(staged, target)
  }
  try {
    if (!exists(itemsDir)) {
      mkdirSync(itemsDir)
    } else if (!statSync(itemsDir).isDirectory() || lstatSync(itemsDir).isSymbolicLink()) {
      throw new Error('items is not a plain folder')
    }
    for (const type of ITEM_TYPES) replace(join('items', `${type}.json`))
    // Any other `items/*.json` (an unknown type, a different case) would make the pack fail to
    // load after a valid import: it goes to the backup as well.
    const known = new Set<string>(ITEM_TYPES.map((t) => `${t}.json`))
    for (const name of readdirSync(itemsDir)) {
      if (name.endsWith('.json') && !known.has(name)) {
        move(join(itemsDir, name), join(backup, 'items', name))
      }
    }
    replace('pack.json')
    replace('review.md')
  } catch (e) {
    let undone = true
    for (const m of done.reverse()) {
      try {
        renameSync(m.to, m.from)
      } catch {
        undone = false
      }
    }
    // Could not restore everything: keep the old files out of the staging cleanup.
    if (!undone) {
      try {
        renameSync(backup, join(dirname(staging), `.failed-import-${basename(staging)}`))
      } catch {
        // nothing more to do: the error below reaches the log
      }
    }
    throw e
  }
}
