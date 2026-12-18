import { existsSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { JobFailed } from './errors.ts'
import { ingestDeck } from './ingest-deck.ts'

describe('ingestDeck', () => {
  it('turns a broken PDF into an input error for the Studio', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'ap-ingest-'))
    const file = join(dir, 'broken.pdf')
    writeFileSync(file, '%PDF-1.7\nthis is not really a pdf\n')
    const outDir = join(dir, 'out')
    const err = await ingestDeck({
      file,
      kind: 'pdf',
      outDir,
      signal: new AbortController().signal,
      log: () => {},
    }).catch((e) => e)
    expect(err).toBeInstanceOf(JobFailed)
    expect((err as JobFailed).error.code).toBe('input')
    expect((err as JobFailed).error.message).toMatch(/could not read the deck/)
    expect(existsSync(join(outDir, 'ingest.json'))).toBe(false)
  }, 30_000)
})
