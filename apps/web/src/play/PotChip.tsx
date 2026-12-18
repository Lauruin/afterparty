import { Chip, colors } from '@afterparty/theme'
import { useTranslation } from 'react-i18next'
import { type PotResults, potLine } from '../net/pot-results.ts'

/** Phone round results (T6.7): what my bet brought: won the pot, returned, or lost. */
export function PotChip({ pot, playerId }: { pot: PotResults; playerId: string }) {
  const { t } = useTranslation()
  const mine = pot[playerId]
  if (!mine) return null
  const line = potLine(playerId, mine)
  const key =
    line.outcome === 'won'
      ? 'bets.youWon'
      : line.outcome === 'even'
        ? 'bets.returned'
        : 'bets.youLost'
  return (
    <Chip
      color={
        line.outcome === 'won'
          ? colors.correct
          : line.outcome === 'lost'
            ? colors.wrong
            : colors.shadow
      }
      style={{ fontSize: 20 }}
    >
      ♠ {t(key, { points: line.points })}
    </Chip>
  )
}
