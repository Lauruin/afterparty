import { ANSWER_COLORS, SketchButton } from '@afterparty/theme'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

/** Friendly empty state when there is no pack yet: two big ways to get one. */
export function NoPacksState() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <p style={{ margin: 0, fontSize: 22 }}>{t('studio.playPage.empty')}</p>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
          gap: 16,
        }}
      >
        <SketchButton
          seed="empty-gen"
          size="big"
          fill={ANSWER_COLORS.circle}
          onClick={() => navigate('/studio/create/generate')}
        >
          ✦ {t('studio.menu.items.generate.label')}
        </SketchButton>
        <SketchButton
          seed="empty-imp"
          size="big"
          fill={ANSWER_COLORS.triangle}
          onClick={() => navigate('/studio/create/import')}
        >
          ⇩ {t('studio.menu.items.import.label')}
        </SketchButton>
      </div>
    </div>
  )
}
