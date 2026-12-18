import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

export interface PackListEntry {
  slug: string
  title: string
  language: string
  itemCounts: Record<string, number>
  disabledCount: number
  slideCount?: number
  updatedAt: string
}

/** `GET /api/packs` also lists packs that fail to load (e.g. a generation with errors). */
export type PackListItem = PackListEntry | { slug: string; error: string; updatedAt: string }

export const isLoadable = (p: PackListItem): p is PackListEntry => !('error' in p)

/** The pack list of the Studio server; `reload` fetches it again. */
export function usePacks(): {
  allPacks: PackListItem[] | null
  packs: PackListEntry[] | null
  brokenPacks: PackListItem[]
  error: string | null
  reload: () => void
} {
  const { t } = useTranslation()
  const [allPacks, setAllPacks] = useState<PackListItem[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(() => {
    fetch('/api/packs')
      .then(async (r) => {
        if (r.status === 403 || r.status === 401) throw new Error(t('studio.forbidden'))
        if (!r.ok) throw new Error(`HTTP ${r.status}`)
        return (await r.json()) as { packs: PackListItem[] }
      })
      .then((d) => {
        setError(null)
        setAllPacks(d.packs)
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
  }, [t])
  useEffect(reload, [reload])

  return {
    allPacks,
    packs: allPacks?.filter(isLoadable) ?? null,
    brokenPacks: allPacks?.filter((p) => !isLoadable(p)) ?? [],
    error,
    reload,
  }
}
