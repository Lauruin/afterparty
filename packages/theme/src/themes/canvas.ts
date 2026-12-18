import { hexToNumber } from '../color.ts'
import { getActiveTheme, resolveColor } from './active-theme.ts'

/**
 * Theme values for canvas and Phaser (T7.17), which cannot read CSS variables: pass any token
 * (`colors.ink`, `ANSWER_COLORS.circle`) or hex and get a concrete value of the active theme.
 */
export function canvasColor(color: string): string {
  return resolveColor(color)
}

/** As `canvasColor`, as a 0xRRGGBB number (Phaser shapes and tints). */
export function canvasColorNumber(color: string): number {
  return hexToNumber(resolveColor(color))
}

/** Body font family of the active theme (Phaser text). */
export function canvasFont(): string {
  return getActiveTheme().font.body
}
