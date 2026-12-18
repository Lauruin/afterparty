import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { commitStaged, importReview, removeStaleStaging, withStaging } from './commit.ts'

let root: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'afterparty-import-'))
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

/** A pack folder with old files and a staging folder with new ones. */
function setup() {
  const packDir = join(root, 'deck')
  mkdirSync(join(packDir, 'items'), { recursive: true })
  writeFileSync(join(packDir, 'ingest.json'), 'ingest')
  writeFileSync(join(packDir, 'overrides.json'), 'overrides')
  writeFileSync(join(packDir, 'pack.json'), 'old pack')
  writeFileSync(join(packDir, 'items', 'mcq.json'), 'old mcq')
  writeFileSync(join(packDir, 'items', 'term.json'), 'old term')
  const staging = join(root, '.import-x')
  mkdirSync(join(staging, 'pack', 'items'), { recursive: true })
  writeFileSync(join(staging, 'pack', 'pack.json'), 'new pack')
  writeFileSync(join(staging, 'pack', 'items', 'mcq.json'), 'new mcq')
  return { packDir, staging }
}

const read = (p: string) => readFileSync(p, 'utf8')

describe('commitStaged', () => {
  it('moves new files in, removes stale item files, keeps ingest and overrides', () => {
    const { packDir, staging } = setup()
    commitStaged(staging, packDir, importReview(new Date('2026-12-17T09:00:00Z')))
    expect(read(join(packDir, 'pack.json'))).toBe('new pack')
    expect(read(join(packDir, 'items', 'mcq.json'))).toBe('new mcq')
    expect(existsSync(join(packDir, 'items', 'term.json'))).toBe(false)
    expect(read(join(packDir, 'ingest.json'))).toBe('ingest')
    expect(read(join(packDir, 'overrides.json'))).toBe('overrides')
    expect(read(join(packDir, 'review.md'))).toContain(
      'Imported from an external agent on 2026-12-17',
    )
  })

  it('also moves unknown item files out, so the committed pack loads', () => {
    const { packDir, staging } = setup()
    writeFileSync(join(packDir, 'items', 'notes.json'), '{}')
    writeFileSync(join(packDir, 'items', 'readme.txt'), 'kept')
    commitStaged(staging, packDir, 'review')
    expect(readdirSync(join(packDir, 'items')).sort()).toEqual(['mcq.json', 'readme.txt'])
  })

  it('restores every old file when the last step fails (after pack.json was swapped)', () => {
    const { packDir, staging } = setup()
    writeFileSync(join(packDir, 'items', 'notes.json'), 'old notes')
    writeFileSync(join(packDir, 'review.md'), 'old review')
    // review.md's backup slot is a non-empty folder: backing up the old review.md fails.
    mkdirSync(join(staging, 'backup', 'review.md', 'z'), { recursive: true })
    expect(() => commitStaged(staging, packDir, 'review')).toThrow()
    expect(read(join(packDir, 'pack.json'))).toBe('old pack')
    expect(read(join(packDir, 'items', 'mcq.json'))).toBe('old mcq')
    expect(read(join(packDir, 'items', 'term.json'))).toBe('old term')
    expect(read(join(packDir, 'items', 'notes.json'))).toBe('old notes')
    expect(read(join(packDir, 'review.md'))).toBe('old review')
    expect(read(join(staging, 'pack', 'pack.json'))).toBe('new pack')
  })

  it('restores every old file when a step fails midway', () => {
    const { packDir, staging } = setup()
    // The backup slot of pack.json is taken by a non-empty folder: moving the old pack.json fails
    // after the item files were already swapped.
    mkdirSync(join(staging, 'backup', 'pack.json'), { recursive: true })
    writeFileSync(join(staging, 'backup', 'pack.json', 'x'), 'x')
    expect(() => commitStaged(staging, packDir, 'review')).toThrow()
    expect(read(join(packDir, 'pack.json'))).toBe('old pack')
    expect(read(join(packDir, 'items', 'mcq.json'))).toBe('old mcq')
    expect(read(join(packDir, 'items', 'term.json'))).toBe('old term')
    expect(existsSync(join(packDir, 'review.md'))).toBe(false)
  })
})

describe('staging folders', () => {
  it('are removed after use, also when the work throws', () => {
    withStaging(root, (dir) => writeFileSync(join(dir, 'f'), 'x'))
    expect(() =>
      withStaging(root, () => {
        throw new Error('boom')
      }),
    ).toThrow('boom')
    expect(readdirSync(root)).toEqual([])
  })

  it('leftovers older than an hour are cleaned up', () => {
    const old = join(root, '.import-old')
    const fresh = join(root, '.import-fresh')
    mkdirSync(old)
    mkdirSync(fresh)
    mkdirSync(join(root, 'deck'))
    const hourAgo = new Date(Date.now() - 2 * 60 * 60 * 1000)
    utimesSync(old, hourAgo, hourAgo)
    removeStaleStaging(root)
    expect(readdirSync(root).sort()).toEqual(['.import-fresh', 'deck'])
  })
})
