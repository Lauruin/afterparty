import { type CSSProperties, type ReactNode, useMemo, useRef } from 'react'
import { type RoughOptions, seedOf, sketch } from '../rough.ts'
import { useTheme } from '../themes/active-theme.ts'
import { colors } from '../tokens.ts'
import { crispSurface } from './crisp-surface.ts'
import { SketchSvg } from './SketchSvg.tsx'
import { useSize } from './use-size.ts'

export interface SketchBoxProps {
  children?: ReactNode
  /** Fill colour (hachured unless `fillStyle` says otherwise). */
  fill?: string
  fillStyle?: 'hachure' | 'solid' | 'cross-hatch' | 'zigzag'
  stroke?: string
  strokeWidth?: number
  /** Stable shape per element. */
  seed?: string
  /** Second offset outline in light grey (art-direction §3, "depth"). */
  shadow?: boolean
  /** Rotation in degrees (boxes may wobble ±1.5°, text inside is not rotated separately). */
  tilt?: number
  /** Soft glow around the box in crisp themes that have one (correct answers, D95). */
  glow?: boolean
  className?: string
  style?: CSSProperties
  as?: 'div' | 'section' | 'li'
}

/**
 * A div with a hand-drawn rectangle behind its content; in crisp themes a flat rounded surface
 * (one border weight, tint for hachure fills, elevation for `shadow`, no tilt).
 */
export function SketchBox({
  children,
  fill,
  fillStyle = 'hachure',
  stroke,
  strokeWidth,
  seed = 'box',
  shadow = false,
  tilt = 0,
  glow = false,
  className,
  style,
  as: Tag = 'div',
}: SketchBoxProps) {
  const ref = useRef<HTMLDivElement>(null)
  const theme = useTheme()
  const crisp = theme.render === 'crisp'
  const { width, height } = useSize(ref)
  const paths = useMemo(() => {
    if (crisp || width < 4 || height < 4) return []
    const s = seedOf(seed)
    const o: RoughOptions = { seed: s, stroke: stroke ?? colors.ink }
    if (strokeWidth !== undefined) o.strokeWidth = strokeWidth
    if (fill) {
      o.fill = fill
      o.fillStyle = fillStyle
      o.hachureGap = 8
      o.fillWeight = 2
    }
    const main = sketch({ kind: 'rect', x: 2, y: 2, w: width - 4, h: height - 4 }, o)
    if (!shadow) return main
    const back = sketch(
      { kind: 'rect', x: 5, y: 5, w: width - 4, h: height - 4 },
      { seed: s + 1, stroke: colors.shadow },
    )
    return [...back, ...main]
  }, [crisp, width, height, fill, fillStyle, stroke, strokeWidth, seed, shadow])
  if (crisp)
    return (
      <Tag
        ref={ref as never}
        className={className}
        style={{
          position: 'relative',
          ...crispSurface({ fill, fillStyle, stroke, raised: shadow, glow }),
          ...style,
        }}
      >
        <div style={{ position: 'relative' }}>{children}</div>
      </Tag>
    )
  return (
    <Tag
      ref={ref as never}
      className={className}
      style={{
        position: 'relative',
        transform: tilt ? `rotate(${tilt}deg)` : undefined,
        ...style,
      }}
    >
      <SketchSvg
        paths={paths}
        width={width}
        height={height}
        style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
      />
      <div style={{ position: 'relative' }}>{children}</div>
    </Tag>
  )
}
