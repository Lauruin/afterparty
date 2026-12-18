import type { MapView } from '@afterparty/engine'
import {
  CategorySymbol,
  Chip,
  categoryStyle,
  colors,
  type PlayerSnap,
  SessionMap,
  Underline,
} from '@afterparty/theme'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { modeKey } from '../i18n/index.ts'
import { faceUrl } from '../net/faces.ts'
import { categoryOf, parsePlan } from '../net/map-view.ts'

/**
 * The host's session map (T6.1): one node per planned round. In the map phase the players walk
 * from the finished round to the next; `view` null shows them standing at `standAt` (shop, T6.2).
 */
export function HostMap({
  planView,
  players,
  code,
  roundIndex,
  view,
  children,
}: {
  planView: string
  players: PlayerSnap[]
  code: string
  /** Index of the round just finished (the node the players stand on without a walk). */
  roundIndex: number
  view: MapView | null
  /** Extra line under the title (the shop's "open" banner, T6.2). */
  children?: React.ReactNode
}) {
  const { t } = useTranslation()
  const nodes = useMemo(
    () =>
      parsePlan(planView).map((e) => ({
        label: t(modeKey(e.modeId, 'title')),
        category: categoryOf(e.modeId),
        modeId: e.modeId,
      })),
    [planView, t],
  )
  const at = view?.fromIndex ?? roundIndex
  const next = view ? nodes[view.toIndex] : undefined
  const cs = categoryStyle(next?.category)
  return (
    <div
      style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        padding: '8px 80px 40px',
        minHeight: 0,
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
        <div className="ap-eyebrow" style={{ fontSize: 28 }}>
          {t('host.map.title')}
        </div>
        {next ? (
          <>
            <h1 style={{ fontSize: 64, lineHeight: 1, margin: 0 }}>
              <CategorySymbol category={next?.category} size={28} />{' '}
              {t('host.map.next', { mode: next.label })}
            </h1>
            <Underline width={420} color={cs.color} />
          </>
        ) : null}
        {children}
      </div>
      <div style={{ flex: 1, width: '100%', minHeight: 0 }}>
        <SessionMap
          nodes={nodes}
          doneCount={view ? view.toIndex : roundIndex + 1}
          at={at}
          {...(view ? { to: view.toIndex, walkMs: view.walkMs } : {})}
          players={players}
          faceUrl={(p) => faceUrl(code, p)}
          doneLabel={t('host.map.done')}
        />
      </div>
      <Chip size="stage" style={{ color: colors.ink }}>
        {t('host.roundOf', { n: (view?.toIndex ?? roundIndex) + 1, total: nodes.length })}
      </Chip>
    </div>
  )
}
