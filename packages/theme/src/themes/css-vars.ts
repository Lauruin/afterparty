import { ANSWER_SHAPES, MODE_CATEGORIES } from '../vocab.ts'
import { COLOR_TOKENS, type ColorToken, type Theme } from './types.ts'

function kebab(s: string): string {
  return s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)
}

/** CSS custom property of a colour role, e.g. `paperDeep` → `--paper-deep`. */
export function colorVarName(token: ColorToken): string {
  return `--${kebab(token)}`
}

/**
 * All CSS custom properties of a theme (set on `<html>` by `applyThemeToDocument`). Components
 * read them through `colors`, `ANSWER_COLORS`, `CATEGORY_STYLE` and global.css, so a theme
 * switch restyles the DOM without re-rendering.
 */
export function themeCssVars(theme: Theme): Record<string, string> {
  const vars: Record<string, string> = {}
  for (const t of COLOR_TOKENS) vars[colorVarName(t)] = theme.colors[t]
  vars['--accent'] = theme.colors.defaultAccent
  for (const s of ANSWER_SHAPES) vars[`--answer-${s}`] = theme.answers[s]
  for (const c of MODE_CATEGORIES) vars[`--category-${c}`] = theme.categories[c]
  vars['--font'] = theme.font.body
  vars['--font-heading'] = theme.font.heading
  vars['--font-weight'] = String(theme.font.bodyWeight)
  vars['--font-weight-heading'] = String(theme.font.headingWeight)
  vars['--font-weight-button'] = String(theme.font.buttonWeight)
  vars['--heading-tracking'] = theme.font.headingTracking
  vars['--font-numeric'] = theme.font.numeric
  vars['--glow-size'] = `${theme.glow}px`
  vars['--stroke-ui'] = `${theme.stroke.ui}px`
  vars['--radius-card'] = `${theme.radius.card}px`
  vars['--radius-input'] = theme.radius.input
  vars['--elevation'] = theme.elevation
  vars['--tint'] = `${Math.round(theme.tint * 100)}%`
  vars['--motion-fast'] = theme.motion.fast
  vars['--motion-easing'] = theme.motion.easing
  // Paper patch behind labels on hachured fills; crisp tints are light enough without it.
  vars['--label-backing'] =
    theme.render === 'rough' ? `var(${colorVarName('paper')})` : 'transparent'
  return vars
}

const VAR_RE = /var\((--[a-z0-9-]+)\)/g

/**
 * Replaces `var(--x)` references with the theme's values. Canvas and Phaser cannot read CSS
 * variables, so everything drawn there goes through this (see `drawPaths`).
 */
export function resolveCssVars(value: string, vars: Readonly<Record<string, string>>): string {
  return value.replace(VAR_RE, (m, name: string) => vars[name] ?? m)
}
