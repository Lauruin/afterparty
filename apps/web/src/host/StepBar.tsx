import { Countdown } from '@afterparty/theme'
import type { ReactNode } from 'react'

/**
 * Host status row of a step between rounds (shop, bets): what is happening, how many players
 * are done and the step's countdown, in one line.
 */
export function StepBar({
  title,
  status,
  phaseEndsAt,
  serverNow,
}: {
  title: ReactNode
  /** e.g. "3 of 5 ready"; hidden when null. */
  status: ReactNode
  phaseEndsAt: number
  serverNow: () => number
}) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 28 }}>
      {title}
      {status === null ? null : <span style={{ fontSize: 34 }}>{status}</span>}
      <Countdown endsAt={phaseEndsAt} serverNow={serverNow} size="small" />
    </div>
  )
}
