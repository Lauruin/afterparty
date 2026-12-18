import { colors } from '@afterparty/theme'

/** Plain meter 0..1 (level progress). Fill plus a text value stay with the caller. */
export function ProgressBar({ fraction }: { fraction: number }) {
  const pct = Math.round(Math.min(1, Math.max(0, fraction)) * 100)
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      style={{
        height: 16,
        margin: '4px 0',
        border: `2px solid ${colors.ink}`,
        borderRadius: 8,
        background: colors.paper,
        overflow: 'hidden',
      }}
    >
      <div style={{ width: `${pct}%`, height: '100%', background: colors.correct }} />
    </div>
  )
}
