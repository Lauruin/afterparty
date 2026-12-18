import { ANSWER_COLORS, colors, SketchBox, SketchButton } from '@afterparty/theme'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { menuItemsOf, type StudioCategoryId } from './menu.ts'

const COLOR: Record<StudioCategoryId, string> = {
  create: ANSWER_COLORS.circle,
  play: ANSWER_COLORS.triangle,
  options: ANSWER_COLORS.square,
}

/** One category of the Studio home: title, hint and its pages as big buttons. */
export function StudioCategoryCard({ category }: { category: StudioCategoryId }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  return (
    <SketchBox
      as="section"
      seed={`home-${category}`}
      fill={colors.card}
      fillStyle="solid"
      shadow
      style={{ padding: '20px 24px 24px' }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 30 }}>
            {t(`studio.menu.categories.${category}.label`)}
          </h2>
          <p className="ap-hint" style={{ margin: '4px 0 0', fontSize: 19 }}>
            {t(`studio.menu.categories.${category}.hint`)}
          </p>
        </div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 230px), 1fr))',
            gap: 14,
          }}
        >
          {menuItemsOf(category).map((i) => (
            <SketchButton
              key={i.id}
              seed={`home-${i.id}`}
              fill={COLOR[category]}
              fillStyle="solid"
              onClick={() => navigate(i.to)}
              style={{ width: '100%', textAlign: 'left', padding: '14px 18px', minHeight: 96 }}
            >
              <span style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
                <span aria-hidden="true" style={{ fontSize: 34, lineHeight: 1 }}>
                  {i.icon}
                </span>
                <span style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <b style={{ fontSize: 22 }}>{t(`studio.menu.items.${i.id}.label`)}</b>
                  <small style={{ fontSize: 17 }}>{t(`studio.menu.items.${i.id}.hint`)}</small>
                </span>
              </span>
            </SketchButton>
          ))}
        </div>
      </div>
    </SketchBox>
  )
}
