import { colors } from '../tokens.ts'
import { Chip } from './TopBar.tsx'

/** Symbol per power-up (T6.2): shape/text, so it never relies on colour. */
export const POWER_UP_SYMBOL: Readonly<Record<string, string>> = {
  'fifty-fifty': '½',
  shield: '🛡',
  double: '×2',
}

/** Small phone chip: "🛡 Shield" while it waits, "🛡 Shield ✓ used" once it fired. */
export function PowerUpChip({
  id,
  label,
  used,
  usedLabel,
}: {
  id: string
  label: string
  used: boolean
  /** Shown after the tick once it fired, e.g. "used". */
  usedLabel: string
}) {
  return (
    <Chip color={colors.highlight} style={{ fontSize: 20, opacity: used ? 0.6 : 1 }}>
      <span aria-hidden="true">{POWER_UP_SYMBOL[id] ?? '★'}</span> {label}
      {used ? (
        <>
          {' '}
          <span aria-hidden="true">✓</span> {usedLabel}
        </>
      ) : null}
    </Chip>
  )
}
