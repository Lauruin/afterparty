import { useTranslation } from 'react-i18next'
import { STUDIO_CATEGORIES } from '../studio/menu.ts'
import { StudioCategoryCard } from '../studio/StudioCategoryCard.tsx'
import { StudioLayout } from '../studio/StudioLayout.tsx'

/** Studio home: the central menu, big buttons grouped in Create, Play and Options. */
export default function StudioRoute() {
  const { t } = useTranslation()
  return (
    <StudioLayout title={t('studio.home.heading')} intro={t('studio.home.intro')}>
      {STUDIO_CATEGORIES.map((c) => (
        <StudioCategoryCard key={c} category={c} />
      ))}
    </StudioLayout>
  )
}
