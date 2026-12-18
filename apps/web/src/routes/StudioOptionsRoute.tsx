import { useTranslation } from 'react-i18next'
import { Navigate, useParams } from 'react-router'
import { AccountsCard } from '../studio/AccountsCard.tsx'
import { AiOptions } from '../studio/AiOptions.tsx'
import { StudioLayout } from '../studio/StudioLayout.tsx'
import { TtsSettingsCard } from '../studio/TtsSettingsCard.tsx'

const CATEGORIES = ['ai', 'voice', 'players'] as const
type Category = (typeof CATEGORIES)[number]
const isCategory = (v: string): v is Category => (CATEGORIES as readonly string[]).includes(v)

/** /studio/options/:category?  ai (default) | voice | players. Characters has its own page. */
export default function StudioOptionsRoute() {
  const { t } = useTranslation()
  const { category = 'ai' } = useParams()
  if (!isCategory(category)) return <Navigate to="/studio/options/ai" replace />
  return (
    <StudioLayout
      title={t(`studio.menu.items.${category}.label`)}
      intro={t(`studio.optionsPage.intro.${category}`)}
    >
      {category === 'ai' ? <AiOptions /> : null}
      {category === 'voice' ? <TtsSettingsCard num={1} /> : null}
      {category === 'players' ? <AccountsCard num={1} /> : null}
    </StudioLayout>
  )
}
