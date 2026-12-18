import { ANSWER_COLORS, Chip, colors, SketchBox } from '@afterparty/theme'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'
import { ItemCard } from './ItemCard.tsx'
import {
  changeOverride,
  fetchItems,
  groupByType,
  type ItemsView,
  type OverrideChange,
  type ReviewRow,
} from './items-api.ts'
import { NoPacksState } from './NoPacksState.tsx'
import { PackPicker } from './PackPicker.tsx'
import { StudioSection } from './StudioSection.tsx'
import { usePacks } from './use-packs.ts'

/** Create > Review items: every item of a pack by type; switch items off or edit their text. */
export function ItemReviewView() {
  const { t } = useTranslation()
  const { packs, brokenPacks, error: loadError } = usePacks()
  const [params, setParams] = useSearchParams()
  const wanted = params.get('pack')
  const slug = packs?.find((p) => p.slug === wanted)?.slug ?? packs?.[0]?.slug ?? null
  const [view, setView] = useState<ItemsView | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!slug) return
    let live = true
    setView(null)
    fetchItems(slug)
      .then((v) => {
        if (live) {
          setView(v)
          setError(null)
        }
      })
      .catch((e: unknown) => live && setError(e instanceof Error ? e.message : String(e)))
    return () => {
      live = false
    }
  }, [slug])

  const change = useCallback(
    async (change_: OverrideChange) => {
      if (!slug) return
      setBusy(true)
      try {
        setView(await changeOverride(slug, change_))
        setError(null)
      } catch (e) {
        setError(
          t('studio.items.saveError', { message: e instanceof Error ? e.message : String(e) }),
        )
      } finally {
        setBusy(false)
      }
    },
    [slug, t],
  )

  const groups = useMemo(() => groupByType(view?.items ?? []), [view])
  const images = useMemo(() => new Map(view?.slides.map((s) => [s.index, s.image])), [view])
  const names = useMemo(() => new Map(view?.concepts.map((c) => [c.id, c.name])), [view])
  const disabledTotal = view?.items.filter((r) => r.disabled).length ?? 0

  return (
    <>
      {loadError || error ? (
        <SketchBox seed="err" fill={colors.wrong} style={{ padding: 12, background: colors.card }}>
          <span style={{ background: colors.card }}>⚠ {loadError ?? error}</span>
        </SketchBox>
      ) : null}
      {packs === null && !loadError ? <p>{t('common.loading')}</p> : null}
      {packs?.length === 0 ? <NoPacksState /> : null}
      {packs && packs.length > 0 ? (
        <PackPicker
          packs={packs}
          brokenPacks={brokenPacks}
          slug={slug}
          showReview={false}
          onSelect={(s) => setParams({ pack: s }, { replace: true })}
        />
      ) : null}
      {slug && view ? (
        <StudioSection
          num={2}
          title={t('studio.items.title')}
          color={ANSWER_COLORS.triangle}
          aside={
            <Chip color={disabledTotal > 0 ? colors.wrong : undefined}>
              {t('studio.items.disabledCount', { count: disabledTotal })}
            </Chip>
          }
        >
          <p className="ap-hint">{t('studio.items.hint')}</p>
          {groups.map((g) => (
            <section key={g.type} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <h3 style={{ margin: 0, fontSize: 24 }}>
                {t(`studio.import.types.${g.type}`)}{' '}
                <small className="ap-hint">
                  ({g.rows.length}
                  {g.disabled > 0
                    ? `, ${t('studio.items.disabledCount', { count: g.disabled })}`
                    : ''}
                  )
                </small>
              </h3>
              <ul
                style={{ margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 12 }}
              >
                {g.rows.map((row: ReviewRow) => (
                  <ItemCard
                    key={row.item.id}
                    row={row}
                    slug={slug}
                    images={images}
                    conceptNames={names}
                    busy={busy}
                    onToggle={() =>
                      void change({
                        itemId: row.item.id,
                        status: row.disabled ? 'active' : 'disabled',
                      })
                    }
                    onSave={(patch) => void change({ itemId: row.item.id, patch })}
                    onReset={() => void change({ itemId: row.item.id, patch: null })}
                  />
                ))}
              </ul>
            </section>
          ))}
        </StudioSection>
      ) : null}
    </>
  )
}
