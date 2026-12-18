import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ITEM_TYPES, type Item, type PackJson, packSchema } from '@afterparty/pack-schema'
import { itemsByType } from './finalize-items.ts'

function writeAtomic(path: string, text: string): void {
  writeFileSync(`${path}.tmp`, text)
  renameSync(`${path}.tmp`, path)
}

const json = (v: unknown) => `${JSON.stringify(v, null, 2)}\n`

/**
 * Writes pack.json, items/<type>.json (removing files of types that have no items any more)
 * and review.md. Never touches ingest.json, slides or overrides.json (presenter edits).
 */
export function writePackFiles(
  packDir: string,
  pack: PackJson,
  items: readonly Item[],
  reviewMarkdown: string,
): void {
  const checked = packSchema.parse(pack)
  const itemsDir = join(packDir, 'items')
  mkdirSync(itemsDir, { recursive: true })
  const groups = itemsByType(items)
  for (const t of ITEM_TYPES) {
    const path = join(itemsDir, `${t}.json`)
    const list = groups.get(t)
    if (list) writeAtomic(path, json(list))
    else if (existsSync(path)) rmSync(path)
  }
  writeAtomic(join(packDir, 'pack.json'), json(checked))
  writeAtomic(join(packDir, 'review.md'), reviewMarkdown)
}
