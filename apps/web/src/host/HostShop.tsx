import type { ShopView } from '@afterparty/engine'
import type { PlayerSnap } from '@afterparty/theme'
import { Chip, colors } from '@afterparty/theme'
import { useTranslation } from 'react-i18next'
import { HostMap } from './HostMap.tsx'
import { StepBar } from './StepBar.tsx'

/**
 * Host screen of the shop phase (T6.2): the session map (figures walk on) plus the shop
 * banner with its timer and "N of M ready". Who bought what is never shown.
 */
export function HostShop({
  planView,
  players,
  code,
  roundIndex,
  view,
  phaseEndsAt,
  serverNow,
}: {
  planView: string
  players: PlayerSnap[]
  code: string
  roundIndex: number
  view: ShopView | null
  phaseEndsAt: number
  serverNow: () => number
}) {
  const { t } = useTranslation()
  return (
    <HostMap planView={planView} players={players} code={code} roundIndex={roundIndex} view={view}>
      <StepBar
        title={
          <Chip size="stage" color={colors.highlight} style={{ color: colors.ink }}>
            {t('shop.open')}
          </Chip>
        }
        status={view ? t('shop.ready', { ready: view.ready, total: view.total }) : null}
        phaseEndsAt={phaseEndsAt}
        serverNow={serverNow}
      />
      <div style={{ fontSize: 32, color: colors.muted }}>{t('shop.hostHint')}</div>
    </HostMap>
  )
}
