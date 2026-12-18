import { emptyPack } from '@afterparty/sprites'
import { describe, expect, it } from 'vitest'
import { clearDraft, draftKey, readDraft, type StorageLike, writeDraft } from './draft.ts'

function memory(): StorageLike & { map: Map<string, string> } {
  const map = new Map<string, string>()
  return {
    map,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  }
}

describe('draft storage', () => {
  it('uses the documented key and round-trips a pack', () => {
    const store = memory()
    const pack = emptyPack('hero', 'Hero', 16)
    expect(writeDraft(pack, store, new Date('2026-01-01T00:00:00Z'))).toBe(true)
    expect(store.map.has('afterparty.sprites.draft.hero')).toBe(true)
    expect(draftKey('hero')).toBe('afterparty.sprites.draft.hero')
    expect(readDraft('hero', store)).toEqual({ savedAt: '2026-01-01T00:00:00.000Z', pack })
  })

  it('returns null for nothing, removes broken drafts', () => {
    const store = memory()
    expect(readDraft('hero', store)).toBeNull()
    store.setItem(draftKey('hero'), '{not json')
    expect(readDraft('hero', store)).toBeNull()
    expect(store.map.size).toBe(0)
  })

  it('rejects a draft that belongs to another id', () => {
    const store = memory()
    writeDraft(emptyPack('other', 'Other', 16), store)
    store.map.set(draftKey('hero'), store.map.get(draftKey('other')) ?? '')
    expect(readDraft('hero', store)).toBeNull()
  })

  it('clearDraft removes it; a full storage reports false', () => {
    const store = memory()
    writeDraft(emptyPack('hero', 'Hero', 16), store)
    clearDraft('hero', store)
    expect(readDraft('hero', store)).toBeNull()
    const full: StorageLike = {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota')
      },
      removeItem: () => {},
    }
    expect(writeDraft(emptyPack('hero', 'Hero', 16), full)).toBe(false)
    expect(writeDraft(emptyPack('hero', 'Hero', 16), null)).toBe(false)
  })
})
