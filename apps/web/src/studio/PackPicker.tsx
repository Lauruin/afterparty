import { ANSWER_COLORS, Chip, colors, SketchButton } from '@afterparty/theme'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { StudioSection } from './StudioSection.tsx'
import type { PackListEntry, PackListItem } from './use-packs.ts'

/** Section 1 of "Start a game": pick the pack; Regenerate and "New pack" lead to Create. */
export function PackPicker({
  packs,
  brokenPacks,
  slug,
  onSelect,
  showReview = true,
}: {
  packs: PackListEntry[]
  brokenPacks: PackListItem[]
  slug: string | null
  onSelect: (slug: string) => void
  /** Offer "Review items" (not on the review page itself). */
  showReview?: boolean
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const pack = packs.find((p) => p.slug === slug) ?? null
  return (
    <StudioSection num={1} title={t('studio.packs')} color={ANSWER_COLORS.circle}>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
          gap: 16,
        }}
      >
        {packs.map((p) => {
          const selected = p.slug === slug
          const items = Object.values(p.itemCounts).reduce((a, b) => a + b, 0)
          return (
            <SketchButton
              key={p.slug}
              seed={p.slug}
              fill={selected ? colors.note : undefined}
              fillStyle="solid"
              onClick={() => onSelect(p.slug)}
              aria-pressed={selected}
              style={{ width: '100%', textAlign: 'left', padding: '14px 18px' }}
            >
              <span style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <span style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                  <b style={{ flex: 1, fontSize: 22, lineHeight: 1.2 }}>{p.title}</b>
                  {selected ? (
                    <span aria-hidden="true" style={{ fontSize: 22 }}>
                      ✓
                    </span>
                  ) : null}
                </span>
                <span style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  <Chip>{p.language.toUpperCase()}</Chip>
                  <Chip>{t('studio.itemCount', { count: items })}</Chip>
                  {p.slideCount ? (
                    <Chip>{t('studio.slideCount', { count: p.slideCount })}</Chip>
                  ) : null}
                </span>
              </span>
            </SketchButton>
          )
        })}
      </div>
      {brokenPacks.map((p) =>
        'error' in p ? (
          <p key={p.slug} className="ap-hint ap-hint--error">
            ⚠ <b>{p.slug}</b>: {t('studio.packBroken', { error: p.error, slug: p.slug })}
          </p>
        ) : null,
      )}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
        {pack?.slideCount ? (
          <SketchButton
            seed="regen"
            onClick={() =>
              navigate(`/studio/create/generate?regenerate=${encodeURIComponent(pack.slug)}`)
            }
          >
            ↻ {t('studio.regenerate')}
          </SketchButton>
        ) : null}
        {pack && showReview ? (
          <SketchButton
            seed="review-items"
            onClick={() => navigate(`/studio/create/review?pack=${encodeURIComponent(pack.slug)}`)}
          >
            ☑ {t('studio.items.review')}
          </SketchButton>
        ) : null}
        <SketchButton seed="new-pack" onClick={() => navigate('/studio/create')}>
          + {t('studio.playPage.newPack')}
        </SketchButton>
      </div>
    </StudioSection>
  )
}
