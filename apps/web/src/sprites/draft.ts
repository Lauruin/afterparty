import { type SpritePack, spritePackSchema } from '@afterparty/sprites'

export const DRAFT_PREFIX = 'afterparty.sprites.draft.'
export const draftKey = (id: string) => `${DRAFT_PREFIX}${id}`

export type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

type DraftRecord = { savedAt: string; pack: SpritePack }

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

/** Keep a copy of the pack in localStorage; returns false when the browser refuses (quota, private mode). */
export function writeDraft(
  pack: SpritePack,
  storage: StorageLike | null = defaultStorage(),
  now: Date = new Date(),
): boolean {
  if (!storage) return false
  try {
    const record: DraftRecord = { savedAt: now.toISOString(), pack }
    storage.setItem(draftKey(pack.id), JSON.stringify(record))
    return true
  } catch {
    return false
  }
}

/** The stored draft of a pack, or null when missing or broken (a broken one is removed). */
export function readDraft(
  id: string,
  storage: StorageLike | null = defaultStorage(),
): { savedAt: string; pack: SpritePack } | null {
  if (!storage) return null
  try {
    const raw = storage.getItem(draftKey(id))
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) throw new Error('bad draft')
    const { savedAt, pack } = parsed as Record<string, unknown>
    const checked = spritePackSchema.safeParse(pack)
    if (typeof savedAt !== 'string' || !checked.success || checked.data.id !== id)
      throw new Error('bad draft')
    return { savedAt, pack: checked.data }
  } catch {
    clearDraft(id, storage)
    return null
  }
}

export function clearDraft(id: string, storage: StorageLike | null = defaultStorage()): void {
  try {
    storage?.removeItem(draftKey(id))
  } catch {
    // nothing to do
  }
}
