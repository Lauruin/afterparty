import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { GeneratorInputError, readIngest } from '@afterparty/generator'
import { SLUG_RE } from '@afterparty/pack-schema'

/** An uploaded deck (ingest.json + slides) that has no pack.json yet. */
export type DeckDraft = { slug: string; sourceFile: string; pageCount: number }

/** Decks waiting for their first generation, sorted by slug; unreadable ones are skipped. */
export function listDecks(packsDir: string): DeckDraft[] {
  if (!existsSync(packsDir)) return []
  const out: DeckDraft[] = []
  for (const slug of readdirSync(packsDir).sort()) {
    const dir = join(packsDir, slug)
    if (!SLUG_RE.test(slug) || existsSync(join(dir, 'pack.json'))) continue
    if (!existsSync(join(dir, 'ingest.json'))) continue
    try {
      const ingest = readIngest(dir)
      out.push({ slug, sourceFile: ingest.sourceFile, pageCount: ingest.pageCount })
    } catch (e) {
      if (!(e instanceof GeneratorInputError)) throw e
    }
  }
  return out
}
