import { clean } from './clean.ts'
import { DEFAULT_THEME, parseThemeId, type ThemeId } from './ids.ts'
import { neon } from './neon.ts'
import { scribble } from './scribble.ts'
import type { Theme } from './types.ts'

/** Every theme by id (T7.17). A new theme is one token file plus one row here. */
export const THEMES: Readonly<Record<ThemeId, Theme>> = { scribble, clean, neon }

/** Tokens for an id from anywhere (state, storage); unknown ids fall back to the default. */
export function themeTokens(id: unknown): Theme {
  return THEMES[parseThemeId(id)] ?? THEMES[DEFAULT_THEME]
}
