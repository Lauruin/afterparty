import { colors, type PlayerSnap, SketchBox } from '@afterparty/theme'
import { useTranslation } from 'react-i18next'
import { type PotResults, potWinners } from '../net/pot-results.ts'

/** At most this many winner names; the rest are "+N more". */
const MAX_NAMES = 3

/** Round results (T6.7): "Ana won the pot +700" for each winner, or "bets returned". */
export function PotBanner({ pot, players }: { pot: PotResults; players: PlayerSnap[] }) {
  const { t } = useTranslation()
  if (Object.keys(pot).length === 0) return null
  const winners = potWinners(pot)
  const nameOf = (id: string) => players.find((p) => p.id === id)?.name ?? '?'
  const shown = winners.slice(0, MAX_NAMES)
  return (
    <SketchBox
      seed="pot-banner"
      fill={colors.note}
      fillStyle="solid"
      shadow
      tilt={-1}
      style={{ padding: '8px 28px', fontSize: 36, textAlign: 'center' }}
    >
      <span aria-hidden="true">♠ </span>
      {shown.length === 0
        ? t('bets.allReturned')
        : shown.map((w) => t('bets.wonPot', { name: nameOf(w.id), points: w.points })).join(' · ')}
      {winners.length > MAX_NAMES
        ? ` · ${t('bets.more', { count: winners.length - MAX_NAMES })}`
        : ''}
    </SketchBox>
  )
}
