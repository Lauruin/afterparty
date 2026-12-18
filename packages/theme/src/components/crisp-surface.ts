import type { CSSProperties } from 'react'
import { colors } from '../tokens.ts'

/**
 * Flat surface style for crisp themes (SketchBox, SketchButton): theme radius, one border
 * weight drawn as an inset shadow (no layout shift against the rough SVG version), a tint for
 * hachure fills, the theme elevation for raised boxes, an optional soft glow (focus, the active
 * pick, correct answers; only themes with `glow > 0` show it, D95). Pure; colours stay CSS
 * variables.
 */
export function crispSurface({
  fill,
  fillStyle = 'hachure',
  stroke,
  raised = false,
  glow = false,
}: {
  fill?: string | undefined
  fillStyle?: string | undefined
  stroke?: string | undefined
  raised?: boolean | undefined
  /** Soft light in the border (or fill) colour; `--glow-size` is 0 in themes without glow. */
  glow?: boolean | undefined
}): CSSProperties {
  const solid = fillStyle === 'solid'
  const background = !fill
    ? colors.card
    : solid
      ? fill
      : `color-mix(in srgb, ${fill} var(--tint), ${colors.card})`
  // Solid fills need no outline; tints get a border in their own colour, plain cards a hairline.
  const border = stroke ?? (fill ? (solid ? null : fill) : colors.line)
  const shadows = [
    border ? `inset 0 0 0 var(--stroke-ui) ${border}` : null,
    raised ? 'var(--elevation)' : null,
    glow
      ? `0 0 var(--glow-size) color-mix(in srgb, ${border ?? fill ?? colors.defaultAccent} 55%, transparent)`
      : null,
  ].filter(Boolean)
  return {
    background,
    borderRadius: 'var(--radius-card)',
    boxShadow: shadows.length ? shadows.join(', ') : 'none',
  }
}
