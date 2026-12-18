import { useEffect, useSyncExternalStore } from 'react'
import { contrastRatio } from '../color.ts'
import { resolveCssVars, themeCssVars } from './css-vars.ts'
import { DEFAULT_THEME, type ThemeId } from './ids.ts'
import { THEMES, themeTokens } from './registry.ts'
import type { Theme } from './types.ts'

/**
 * The theme of this screen (T7.17, D94): one per document, like the sprite pack. A module store
 * instead of a React provider because canvas and Phaser code outside React read it too.
 * Set from the synced session (`useApplyTheme` in use-game), Studio and /dev/theme.
 */
let active: Theme = THEMES[DEFAULT_THEME]
let activeVars = themeCssVars(active)
const listeners = new Set<() => void>()

export function getActiveTheme(): Theme {
  return active
}

/** Switches the theme (unknown ids → default) and restyles the document. */
export function setActiveTheme(id: unknown): void {
  const next = themeTokens(id)
  if (next === active) return
  active = next
  activeVars = themeCssVars(next)
  if (typeof document !== 'undefined') applyThemeToDocument(next)
  for (const fn of [...listeners]) fn()
}

export function subscribeTheme(fn: () => void): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

/** Current theme; re-renders on a switch (needed for geometry: rough vs crisp). */
export function useTheme(): Theme {
  return useSyncExternalStore(subscribeTheme, getActiveTheme, getActiveTheme)
}

/** Uses `id` while mounted and goes back to the default theme on unmount. */
export function useApplyTheme(id: ThemeId | string | undefined): void {
  useEffect(() => {
    setActiveTheme(id)
  }, [id])
  useEffect(() => () => setActiveTheme(DEFAULT_THEME), [])
}

/** Writes the CSS variables and `data-theme`/`data-render` attributes (global.css hooks). */
export function applyThemeToDocument(
  theme: Theme = active,
  root: HTMLElement = document.documentElement,
): void {
  for (const [k, v] of Object.entries(themeCssVars(theme))) root.style.setProperty(k, v)
  root.dataset.theme = theme.id
  root.dataset.render = theme.render
  root.style.colorScheme = theme.colorScheme
}

/** `var(--ink)` etc. → the active theme's value, for canvas, Phaser and contrast maths. */
export function resolveColor(color: string, theme?: Theme): string {
  return resolveCssVars(color, theme ? themeCssVars(theme) : activeVars)
}

/** Ink or card colour (as a live CSS variable), whichever reads better on `fill`. */
export function readableOn(fill: string, theme: Theme = active): 'var(--ink)' | 'var(--card)' {
  const bg = resolveColor(fill, theme)
  const onInk = contrastRatio(theme.colors.ink, bg)
  const onCard = contrastRatio(theme.colors.card, bg)
  return onCard > onInk ? 'var(--card)' : 'var(--ink)'
}
