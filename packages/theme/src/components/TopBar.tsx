import { type CSSProperties, type ReactNode, useMemo, useRef } from 'react'
import { seedOf, sketch } from '../rough.ts'
import { useTheme } from '../themes/active-theme.ts'
import { colors, headerHeight, space } from '../tokens.ts'
import { SketchSvg } from './SketchSvg.tsx'
import { useSize } from './use-size.ts'

/**
 * Slim header bar: content on the left, actions on the right, a hand-drawn rule underneath.
 * `variant="host"` is sized for the 1920×1080 stage, `"phone"` for phones and plain pages.
 */
export function TopBar({
  left,
  right,
  variant = 'phone',
  accent = colors.defaultAccent,
  style,
}: {
  left: ReactNode
  right?: ReactNode
  variant?: 'host' | 'phone'
  /** Colour of the short accent stroke under the left side. */
  accent?: string
  style?: CSSProperties
}) {
  const ref = useRef<HTMLElement>(null)
  const { width } = useSize(ref)
  const host = variant === 'host'
  const theme = useTheme()
  const paths = useMemo(() => {
    if (width < 8) return []
    const y = 4
    return [
      ...sketch(
        { kind: 'line', x1: 2, y1: y, x2: width - 2, y2: y },
        {
          seed: seedOf('topbar'),
          stroke: colors.line,
          strokeWidth: host ? 2.5 : 2,
          roughness: 0.8,
        },
        theme,
      ),
      ...sketch(
        { kind: 'line', x1: 2, y1: y + 1, x2: Math.min(width - 2, host ? 260 : 120), y2: y + 1 },
        {
          seed: seedOf('topbar-accent'),
          stroke: accent,
          strokeWidth: host ? 7 : 5,
          roughness: 0.6,
        },
        theme,
      ),
    ]
  }, [width, host, accent, theme])
  return (
    <header
      ref={ref}
      className={`ap-topbar ap-topbar--${variant}`}
      style={{
        height: host ? headerHeight.host : headerHeight.phone,
        padding: host ? `0 ${space.xxl}px` : `0 ${space.md}px`,
        gap: host ? space.lg : space.xs,
        ...style,
      }}
    >
      <div className="ap-topbar__left">{left}</div>
      {right ? <div className="ap-topbar__right">{right}</div> : null}
      <SketchSvg
        paths={paths}
        width={width}
        height={8}
        style={{ position: 'absolute', left: 0, bottom: -4, pointerEvents: 'none' }}
      />
    </header>
  )
}

/** Product wordmark with a small hachured "party dot". */
export function Wordmark({
  name,
  size = 28,
  accent = colors.defaultAccent,
  suffix,
}: {
  name: string
  size?: number
  accent?: string
  /** Optional second word, e.g. "Studio", drawn in the muted colour. */
  suffix?: string
}) {
  const dot = Math.round(size * 0.9)
  const theme = useTheme()
  const paths = useMemo(() => {
    const disc = { kind: 'ellipse', cx: dot / 2, cy: dot / 2, w: dot - 4, h: dot - 4 } as const
    // Crisp themes: a plain accent dot, no spark.
    if (theme.render === 'crisp')
      return sketch(disc, { fill: accent, fillStyle: 'solid', stroke: 'none' }, theme)
    return [
      ...sketch(
        disc,
        {
          seed: seedOf('logo'),
          fill: accent,
          fillStyle: 'hachure',
          hachureGap: Math.max(3, dot / 8),
          strokeWidth: Math.max(1.5, dot / 16),
        },
        theme,
      ),
      ...sketch(
        {
          kind: 'linear',
          points: [
            [dot * 0.62, dot * 0.1],
            [dot * 0.8, -dot * 0.15],
            [dot * 1.0, dot * 0.02],
          ],
        },
        { seed: seedOf('logo-spark'), strokeWidth: Math.max(1.5, dot / 18) },
        theme,
      ),
    ]
  }, [dot, accent, theme])
  return (
    <span className="ap-wordmark" style={{ fontSize: size, gap: Math.round(size * 0.3) }}>
      <span
        aria-hidden="true"
        style={{ width: dot, height: dot, flex: 'none', display: 'inline-block' }}
      >
        <SketchSvg paths={paths} width={dot} height={dot} />
      </span>
      <span>
        {name}
        {suffix ? <span className="ap-wordmark__suffix"> {suffix}</span> : null}
      </span>
    </span>
  )
}

/** Small pill label (room code, score, category). Colour is never the only signal. */
export function Chip({
  children,
  color,
  size = 'normal',
  style,
  title,
}: {
  children: ReactNode
  /** Colour of the leading swatch; the chip stays white with ink text (art-direction §3). */
  color?: string
  size?: 'normal' | 'stage'
  style?: CSSProperties
  title?: string
}) {
  return (
    <span className={`ap-chip ap-chip--${size}`} title={title} style={style}>
      {color ? (
        <span aria-hidden="true" className="ap-chip__swatch" style={{ background: color }} />
      ) : null}
      {children}
    </span>
  )
}
