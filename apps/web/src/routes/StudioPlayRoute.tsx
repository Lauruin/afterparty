import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'
import { PastSessions } from '../studio/PastSessions.tsx'
import { StudioLayout } from '../studio/StudioLayout.tsx'
import { StudioStartView } from '../studio/StudioStartView.tsx'

/** Studio > Play: `/studio/play` (start a game) and `/studio/play/history` (past sessions). */
export default function StudioPlayRoute() {
  const { t } = useTranslation()
  const { view } = useParams()
  if (view === 'history') {
    return (
      <StudioLayout
        title={t('studio.menu.items.history.label')}
        intro={t('studio.playPage.historyIntro')}
      >
        <PastSessions num={1} />
      </StudioLayout>
    )
  }
  return (
    <StudioLayout title={t('studio.heading')} intro={t('studio.intro')}>
      <StudioStartView />
    </StudioLayout>
  )
}
