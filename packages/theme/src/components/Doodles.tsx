import { useMemo } from 'react'
import { seedOf, sketch } from '../rough.ts'
import { useTheme } from '../themes/active-theme.ts'
import { colors } from '../tokens.ts'
import { SketchSvg } from './SketchSvg.tsx'

/** Tick doodle (correct). Always paired with the feedback colour. */
export function Tick({ size = 32, color = colors.correct }: { size?: number; color?: string }) {
  const theme = useTheme()
  const paths = useMemo(
    () =>
      sketch(
        {
          kind: 'linear',
          points: [
            [size * 0.12, size * 0.55],
            [size * 0.4, size * 0.85],
            [size * 0.9, size * 0.15],
          ],
        },
        { seed: seedOf('tick'), stroke: color, strokeWidth: Math.max(2.5, size / 9) },
        theme,
      ),
    [size, color, theme],
  )
  return (
    <span role="img" aria-label="✓" style={{ display: 'inline-block', width: size, height: size }}>
      <SketchSvg paths={paths} width={size} height={size} />
    </span>
  )
}

/** Cross doodle (wrong). */
export function Cross({ size = 32, color = colors.wrong }: { size?: number; color?: string }) {
  const theme = useTheme()
  const paths = useMemo(() => {
    const o = { seed: seedOf('cross'), stroke: color, strokeWidth: Math.max(2.5, size / 9) }
    return [
      ...sketch(
        { kind: 'line', x1: size * 0.15, y1: size * 0.15, x2: size * 0.85, y2: size * 0.85 },
        o,
        theme,
      ),
      ...sketch(
        { kind: 'line', x1: size * 0.85, y1: size * 0.15, x2: size * 0.15, y2: size * 0.85 },
        o,
        theme,
      ),
    ]
  }, [size, color, theme])
  return (
    <span role="img" aria-label="✗" style={{ display: 'inline-block', width: size, height: size }}>
      <SketchSvg paths={paths} width={size} height={size} />
    </span>
  )
}

/** Underline under headings: a wobbly stroke, or a short straight bar in crisp themes. */
export function Underline({ width, color = colors.ink }: { width: number; color?: string }) {
  const theme = useTheme()
  const paths = useMemo(
    () =>
      theme.render === 'crisp'
        ? sketch(
            { kind: 'line', x1: 2, y1: 6, x2: width - 2, y2: 6 },
            { stroke: color, strokeWidth: 4 },
            theme,
          )
        : sketch(
            {
              kind: 'curve',
              points: [
                [0, 6],
                [width * 0.3, 2],
                [width * 0.7, 9],
                [width, 4],
              ],
            },
            { seed: seedOf('ul'), stroke: color, strokeWidth: 3 },
            theme,
          ),
    [width, color, theme],
  )
  return <SketchSvg paths={paths} width={width} height={12} style={{ display: 'block' }} />
}
