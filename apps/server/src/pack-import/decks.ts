import { existsSync, lstatSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { GeneratorInputError, readIngest } from '@afterparty/generator'
import { type Ingest, SLUG_RE } from '@afterparty/pack-schema'

/** Most decks the import page lists. */
export const MAX_LISTED_DECKS = 200

/** A folder with a valid ingest.json: a draft (no pack yet) or a finished pack. */
export type ImportDeck = { slug: string; sourceFile: string; pageCount: number; hasPack: boolean }

export type Deck = { slug: string; dir: string; ingest: Ingest }

/** The deck folder of `slug` with its schema-checked ingest.json, or null. */
export function readDeck(packsDir: string, slug: string): Deck | null {
  if (!SLUG_RE.test(slug)) return null
  const dir = join(packsDir, slug)
  try {
    if (!statSync(dir).isDirectory()) return null
    return { slug, dir, ingest: readIngest(dir) }
  } catch (e) {
    // Missing, unreadable or invalid: not a deck (the Studio lists broken packs elsewhere).
    if (e instanceof GeneratorInputError || e instanceof Error) return null
    throw e
  }
}

/** True when the pack folder itself is a symbolic link (imports never write through one). */
export function isLinkedDir(dir: string): boolean {
  try {
    return lstatSync(dir).isSymbolicLink()
  } catch {
    return false
  }
}

/** Every deck under `packsDir`, sorted by slug, at most `MAX_LISTED_DECKS`. */
export function listImportDecks(packsDir: string): ImportDeck[] {
  if (!existsSync(packsDir)) return []
  const out: ImportDeck[] = []
  for (const name of readdirSync(packsDir).sort()) {
    if (out.length >= MAX_LISTED_DECKS) break
    const deck = readDeck(packsDir, name)
    if (!deck) continue
    out.push({
      slug: deck.slug,
      sourceFile: deck.ingest.sourceFile,
      pageCount: deck.ingest.pageCount,
      hasPack: existsSync(join(deck.dir, 'pack.json')),
    })
  }
  return out
}
