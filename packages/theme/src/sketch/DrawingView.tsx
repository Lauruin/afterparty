import type { CSSProperties } from 'react'
import { colors } from '../tokens.ts'
import { CANVAS_UNITS, type Drawing, strokePath } from './strokes.ts'

/**
 * On screen the pen colours follow the theme (D95): index 0 is ink, 1 the warm and 2 the blue
 * status colour, drawn on a card. Light themes keep the stored hex values; Neon draws light on
 * dark. Exports keep the stored `SKETCH_COLORS`.
 */
export const SKETCH_INKS: readonly string[] = [colors.ink, colors.wrong, colors.blue]

/** Pen colour of a stroke colour index on screen (unknown → ink). */
export const sketchInk = (c: number): string => SKETCH_INKS[c] ?? colors.ink

/** Renders a freehand drawing (square, scales to its container). */
export function DrawingView({
  drawing,
  style,
  background = colors.card,
  title,
}: {
  drawing: Drawing
  style?: CSSProperties
  background?: string
  title?: string
}) {
  return (
    <svg
      viewBox={`0 0 ${CANVAS_UNITS} ${CANVAS_UNITS}`}
      role="img"
      aria-label={title}
      style={{ display: 'block', width: '100%', aspectRatio: '1 / 1', background, ...style }}
    >
      {drawing.map((s) => (
        <path key={s.id} d={strokePath(s)} fill={sketchInk(s.c)} />
      ))}
    </svg>
  )
}
