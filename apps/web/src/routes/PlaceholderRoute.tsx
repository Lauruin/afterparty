import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'

type RouteKey = 'play' | 'host' | 'remote' | 'studio' | 'devTheme' | 'notFound'

export function PlaceholderRoute({ routeKey }: { routeKey: RouteKey }) {
  const { t } = useTranslation()
  const { code } = useParams()
  return (
    <main>
      <h1>{t(`routes.${routeKey}.title`)}</h1>
      {code ? <p>{t('routes.codeParam', { code })}</p> : null}
    </main>
  )
}
