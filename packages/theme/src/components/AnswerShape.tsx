import { useMemo } from 'react'
import { type SketchPath, seedOf, sketch } from '../rough.ts'
import { getActiveTheme, useTheme } from '../themes/active-theme.ts'
import type { Theme } from '../themes/types.ts'
import { ANSWER_COLORS, type AnswerShapeName, answerShape, colors } from '../tokens.ts'
import { SketchSvg } from './SketchSvg.tsx'

function starPoints(cx: number, cy: number, r: number): [number, number][] {
  const pts: [number, number][] = []
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    const rr = i % 2 === 0 ? r : r * 0.45
    pts.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)])
  }
  return pts
}

/**
 * Answer shape paths: hachured with an ink outline (rough), or solid with softly rounded
 * corners (crisp: the outline is the fill colour with round joins).
 */
export function shapePaths(
  shape: AnswerShapeName,
  size: number,
  fillColor?: string,
  theme: Theme = getActiveTheme(),
): SketchPath[] {
  const fill = fillColor ?? ANSWER_COLORS[shape]
  const o =
    theme.render === 'crisp'
      ? { fill, fillStyle: 'solid', stroke: fill, strokeWidth: Math.max(1.5, size / 14) }
      : {
          seed: seedOf(shape),
          fill,
          fillStyle: 'hachure',
          hachureGap: Math.max(3, size / 9),
          fillWeight: Math.max(1.5, size / 24),
          strokeWidth: Math.max(1.5, size / 22),
          stroke: colors.ink,
        }
  const sk: typeof sketch = (sh, options) => sketch(sh, options, theme)
  const m = size * 0.08
  const s = size - 2 * m
  switch (shape) {
    case 'circle':
      return sk({ kind: 'ellipse', cx: size / 2, cy: size / 2, w: s, h: s }, o)
    case 'triangle':
      return sk(
        {
          kind: 'polygon',
          points: [
            [size / 2, m],
            [size - m, size - m],
            [m, size - m],
          ],
        },
        o,
      )
    case 'square':
      return sk({ kind: 'rect', x: m * 1.5, y: m * 1.5, w: s - m, h: s - m }, o)
    case 'star':
      return sk({ kind: 'polygon', points: starPoints(size / 2, size / 2 + m * 0.3, s / 2) }, o)
  }
}

/** Shape for an answer option (colour + shape, never colour alone). */
export function AnswerShape({
  index,
  shape,
  size = 48,
  color,
  label,
}: {
  index?: number
  shape?: AnswerShapeName
  size?: number
  color?: string
  label?: string
}) {
  const name = shape ?? answerShape(index ?? 0)
  const theme = useTheme()
  const paths = useMemo(() => shapePaths(name, size, color, theme), [name, size, color, theme])
  return (
    <span
      role="img"
      aria-label={label ?? name}
      style={{ display: 'inline-block', width: size, height: size, flex: 'none' }}
    >
      <SketchSvg paths={paths} width={size} height={size} />
    </span>
  )
}
