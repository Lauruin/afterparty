import { describe, expect, it } from 'vitest'
import { normalizeItems, normalizePack } from './normalize.ts'

const ctx = {
  slug: 'deck',
  ingest: { sourceFile: 'Deck.pdf', pdfSha256: 'a'.repeat(64) },
  now: new Date('2026-12-17T10:00:00Z'),
  guideVersion: 3,
}

describe('normalizePack', () => {
  it('overwrites the deck fields and the generator, keeps the rest', () => {
    const out = normalizePack(
      {
        schemaVersion: 1,
        meta: {
          slug: 'wrong',
          title: 'T',
          language: 'en',
          sourceFile: 'x',
          pdfSha256: '0'.repeat(64),
          createdAt: 'yesterday',
          generator: {
            by: 'claude-code',
            model: `  ${'m'.repeat(150)}  `,
            guideVersion: 1,
            provider: 'openai',
          },
        },
        concepts: [],
      },
      ctx,
    )
    expect(out).toEqual({
      schemaVersion: 1,
      meta: {
        slug: 'deck',
        title: 'T',
        language: 'en',
        sourceFile: 'Deck.pdf',
        pdfSha256: 'a'.repeat(64),
        createdAt: '2026-12-17T10:00:00.000Z',
        generator: { by: 'import', model: 'm'.repeat(100), guideVersion: 1 },
      },
      concepts: [],
    })
  })

  it('fills a missing or odd generator and leaves non-objects alone', () => {
    const out = normalizePack({ meta: { generator: { model: 7, guideVersion: 1.5 } } }, ctx) as {
      meta: { generator: unknown }
    }
    expect(out.meta.generator).toEqual({ by: 'import', guideVersion: 3 })
    const bare = normalizePack({}, ctx) as { meta: Record<string, unknown> }
    expect(bare.meta.slug).toBe('deck')
    expect(normalizePack([1], ctx)).toEqual([1])
    expect(normalizePack(null, ctx)).toBeNull()
  })
})

describe('normalizeItems', () => {
  it('adds origin "ai" where missing only', () => {
    expect(normalizeItems([{ id: 'a' }, { id: 'b', origin: 'manual' }, 3])).toEqual([
      { id: 'a', origin: 'ai' },
      { id: 'b', origin: 'manual' },
      3,
    ])
    expect(normalizeItems({ id: 'a' })).toEqual({ id: 'a' })
  })
})
