import { useEffect, useMemo, useState } from 'react'
import { seedOf, sketch } from '../rough.ts'
import { useTheme } from '../themes/active-theme.ts'
import { colors } from '../tokens.ts'
import { SketchSvg } from './SketchSvg.tsx'

/** Re-renders every `ms` while mounted; returns the current server time. */
export function useServerNow(serverNow: () => number, ms = 200): number {
  const [now, setNow] = useState(serverNow)
  useEffect(() => {
    const id = setInterval(() => setNow(serverNow()), ms)
    return () => clearInterval(id)
  }, [serverNow, ms])
  return now
}

/** Seconds left as a big number plus a hand-drawn bar. Hidden when there is no timer. */
export function Countdown({
  endsAt,
  totalMs,
  serverNow,
  size = 'big',
}: {
  /** Server epoch ms; 0 = no timer. */
  endsAt: number
  /** Full phase length for the bar (optional). */
  totalMs?: number
  serverNow: () => number
  size?: 'big' | 'small'
}) {
  const now = useServerNow(serverNow)
  const left = endsAt > 0 ? Math.max(0, endsAt - now) : 0
  const secs = Math.ceil(left / 1000)
  const width = size === 'big' ? 240 : 140
  const frac = totalMs && totalMs > 0 ? Math.min(1, left / totalMs) : null
  const theme = useTheme()
  const bar = useMemo(() => {
    if (frac === null) return []
    const fill = frac < 0.25 ? colors.wrong : colors.ink
    // Crisp themes: a rounded track with a rounded fill, no outline.
    if (theme.render === 'crisp')
      return [
        ...sketch(
          { kind: 'rect', x: 2, y: 3, w: width - 4, h: 12, r: 6 },
          { stroke: 'none', fill: colors.paperDeep, fillStyle: 'solid' },
          theme,
        ),
        ...(frac > 0.01
          ? sketch(
              { kind: 'rect', x: 2, y: 3, w: Math.max(12, (width - 4) * frac), h: 12, r: 6 },
              { stroke: 'none', fill, fillStyle: 'solid' },
              theme,
            )
          : []),
      ]
    return [
      ...sketch({ kind: 'rect', x: 2, y: 2, w: width - 4, h: 14 }, { seed: seedOf('cd') }, theme),
      ...(frac > 0.01
        ? sketch(
            { kind: 'rect', x: 4, y: 4, w: Math.max(2, (width - 8) * frac), h: 10 },
            {
              seed: seedOf('cdf'),
              stroke: 'none',
              fill,
              fillStyle: 'solid',
              roughness: 0.6,
            },
            theme,
          )
        : []),
    ]
  }, [frac, width, theme])
  if (endsAt <= 0) return null
  return (
    <div className={`sk-countdown sk-countdown--${size}`} aria-live="off">
      <span className="sk-countdown__num">{secs}</span>
      {frac !== null ? <SketchSvg paths={bar} width={width} height={18} /> : null}
    </div>
  )
}
