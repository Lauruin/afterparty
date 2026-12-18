import {
  emptyPack,
  type SpritePackSummary,
  type SpriteSize,
  slugifyName,
  summarizePack,
  uniqueId,
} from '@afterparty/sprites'
import { useCallback, useEffect, useState } from 'react'
import { clampName } from './pack-name.ts'
import { apiErrorMessage, deleteSprite, getSprite, listSprites, putSprite } from './sprites-api.ts'

/** The list of sprite packs on the server and the actions that change it. */
export function useSpriteLibrary(forbidden: string) {
  const [sprites, setSprites] = useState<SpritePackSummary[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const reload = useCallback(async () => {
    try {
      setSprites(await listSprites())
      setError(null)
    } catch (e) {
      setError(apiErrorMessage(e, forbidden))
      setSprites((s) => s ?? [])
    }
  }, [forbidden])
  useEffect(() => {
    void reload()
  }, [reload])

  /** Put a fresh summary into the list (after an autosave) without asking the server. */
  const upsert = useCallback((summary: SpritePackSummary) => {
    setSprites((list) => (list ? list.map((s) => (s.id === summary.id ? summary : s)) : list))
  }, [])

  const run = useCallback(
    async (job: () => Promise<string | null>): Promise<string | null> => {
      setBusy(true)
      try {
        const id = await job()
        setError(null)
        return id
      } catch (e) {
        setError(apiErrorMessage(e, forbidden))
        return null
      } finally {
        setBusy(false)
      }
    },
    [forbidden],
  )

  const create = useCallback(
    (name: string, size: SpriteSize) =>
      run(async () => {
        const id = uniqueId(
          slugifyName(name),
          (sprites ?? []).map((s) => s.id),
        )
        const pack = emptyPack(id, name, size)
        await putSprite(pack)
        setSprites((list) => [...(list ?? []), summarizePack(pack, new Date().toISOString())])
        return id
      }),
    [run, sprites],
  )

  const duplicate = useCallback(
    (sourceId: string, name: string) =>
      run(async () => {
        const source = await getSprite(sourceId)
        const safeName = clampName(name) // "<name> copy" may exceed the schema's name limit
        const id = uniqueId(
          slugifyName(safeName),
          (sprites ?? []).map((s) => s.id),
        )
        const { updatedAt: _unused, ...rest } = source
        const pack = { ...rest, id, name: safeName }
        await putSprite(pack)
        setSprites((list) => [...(list ?? []), summarizePack(pack, new Date().toISOString())])
        return id
      }),
    [run, sprites],
  )

  const remove = useCallback(
    (id: string) =>
      run(async () => {
        await deleteSprite(id)
        setSprites((list) => (list ? list.filter((s) => s.id !== id) : list))
        return id
      }),
    [run],
  )

  return { sprites, error, setError, busy, reload, upsert, create, duplicate, remove, run }
}
