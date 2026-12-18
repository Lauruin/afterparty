/** Design tokens shared by all themes; per-theme values live in `themes/` (T7.17). */
import { contrastRatio, hexToRgb, saturation } from './color.ts'
import { getActiveTheme } from './themes/active-theme.ts'
import { colorVarName } from './themes/css-vars.ts'
import { COLOR_TOKENS, type ColorToken } from './themes/types.ts'
import { ANSWER_SHAPES, type AnswerShapeName, MODE_CATEGORIES, type ModeCategory } from './vocab.ts'

export { contrastRatio, hexToNumber } from './color.ts'
export * from './vocab.ts'

/**
 * Colour roles as live CSS variables (`var(--ink)` …) of the active theme (T7.17, D94): use
 * them in styles and SVG; canvas/Phaser code resolves them with `resolveColor`. The hex values
 * per theme live in `themes/<id>.ts`.
 */
export const colors = Object.fromEntries(
  COLOR_TOKENS.map((t) => [t, `var(${colorVarName(t)})`]),
) as Readonly<Record<ColorToken, string>>

/** Spacing scale in px (4-based). Use these instead of ad-hoc paddings and gaps. */
export const space = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
  xxxl: 64,
} as const

/**
 * Type scale in px. `host` sizes are for the 1920×1080 stage (art-direction §3: prompt 44–56,
 * options 32–40, labels ≥ 24); `phone` sizes are CSS px at 360 px width.
 */
export const fontSize = {
  host: {
    label: 24,
    small: 28,
    body: 34,
    option: 38,
    prompt: 52,
    title: 72,
    hero: 110,
  },
  phone: {
    small: 16,
    label: 18,
    body: 22,
    title: 28,
    hero: 36,
  },
} as const

/** Corner radii for plain (non-rough) elements such as inputs and chips. */
export const radius = {
  sm: 6,
  md: 10,
  pill: 999,
} as const

/** Height of the slim header bar: on the host stage (1080p px) and on phones (CSS px). */
export const headerHeight = { host: 96, phone: 56 } as const

/**
 * One accent colour + symbol per mode category (round intros, results). Okabe–Ito colours,
 * always shown together with the symbol and the category name (never colour alone).
 */
const CATEGORY_SYMBOLS: Record<ModeCategory, string> = {
  speed: '⚡',
  slide: '🖼',
  social: '💬',
  creative: '✏',
  coop: '🤝',
  breather: '☕',
}
export const CATEGORY_STYLE = Object.fromEntries(
  MODE_CATEGORIES.map((c) => [c, { color: `var(--category-${c})`, symbol: CATEGORY_SYMBOLS[c] }]),
) as Readonly<Record<ModeCategory, { color: string; symbol: string }>>

export function categoryStyle(category: string | undefined): { color: string; symbol: string } {
  return (
    (category &&
      (CATEGORY_STYLE as Record<string, { color: string; symbol: string }>)[category]) || {
      color: colors.defaultAccent,
      symbol: '★',
    }
  )
}

/** Answer slot colours (colour + shape, colour-blind safe) as live CSS variables. */
export const ANSWER_COLORS = Object.fromEntries(
  ANSWER_SHAPES.map((s) => [s, `var(--answer-${s})`]),
) as Readonly<Record<AnswerShapeName, string>>

/**
 * Background for text sitting on a fill (hachure needs a paper patch, crisp tints do not).
 * Use instead of `colors.paper` behind labels on coloured boxes.
 */
export const labelBacking = 'var(--label-backing)'

/** Font families of the active theme (CSS variables). */
export const fonts = {
  heading: 'var(--font-heading)',
  body: 'var(--font)',
  /** Timers, scores, codes: pair with `fontVariantNumeric: 'tabular-nums'` or class `ap-num`. */
  numeric: 'var(--font-numeric)',
} as const

/** Rough.js defaults for UI shapes. */
export const roughDefaults = { roughness: 1.2, bowing: 1 } as const

/**
 * Adaptive accent (art-direction §3): first deck colour with contrast ≥ 3 on the theme's paper
 * and saturation ≥ 0.35, else the theme's default accent.
 */
export function pickAccent(
  deckPalette: readonly string[],
  paper: string = getActiveTheme().colors.paper,
): string {
  for (const c of deckPalette) {
    const rgb = hexToRgb(c)
    if (!rgb) continue
    if (contrastRatio(c, paper) >= 3 && saturation(rgb) >= 0.35) return c
  }
  return colors.defaultAccent
}
