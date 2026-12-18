import { useServerNow } from '@afterparty/theme'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { barFraction, secondsLeft, shouldShowPhoneCountdown } from './phone-countdown.ts'

/** Slim phone countdown: seconds number + thin bar, theme variables only. Hidden without a deadline. */
export function PhoneCountdown({
  phase,
  endsAt,
  serverNow,
}: {
  phase: string
  endsAt: number
  serverNow: () => number
}) {
  const { t } = useTranslation()
  const now = useServerNow(serverNow)
  // Longest span seen per deadline; a live pace change moves endsAt, so keep the max.
  const span = useRef({ key: phase, total: 0 })
  if (span.current.key !== phase) span.current = { key: phase, total: 0 }
  if (!shouldShowPhoneCountdown(phase, endsAt, now)) return null
  span.current.total = Math.max(span.current.total, endsAt - now)
  const secs = secondsLeft(endsAt, now)
  const frac = barFraction(endsAt, now, span.current.total)
  const low = frac < 0.25
  return (
    <div
      className="ap-phone-countdown"
      role="timer"
      aria-label={t('play.timeLeft', { count: secs })}
      style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10 }}
    >
      <span
        className="ap-num"
        style={{
          fontSize: 24,
          lineHeight: 1,
          minWidth: 40,
          textAlign: 'right',
          color: 'var(--ink)',
        }}
      >
        {secs}
        <span aria-hidden="true">s</span>
      </span>
      <span
        aria-hidden="true"
        style={{
          flex: 1,
          height: 10,
          borderRadius: 5,
          background: 'var(--paper-deep)',
          boxShadow: 'inset 0 0 0 2px var(--ink)',
          overflow: 'hidden',
        }}
      >
        <span
          style={{
            display: 'block',
            height: '100%',
            width: `${Math.round(frac * 100)}%`,
            background: low ? 'var(--wrong)' : 'var(--ink)',
          }}
        />
      </span>
    </div>
  )
}
