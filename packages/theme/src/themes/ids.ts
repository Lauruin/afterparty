/**
 * Theme ids (T7.17, D89/D94). Pure, no React: the server validates the session setting with it.
 * Adding a theme: its id here, a token file next to `clean.ts` and a row in `registry.ts`.
 */
export const THEME_IDS = ['scribble', 'clean', 'neon'] as const
export type ThemeId = (typeof THEME_IDS)[number]

/** The hand-drawn "Doodle on the deck" look (docs/art-direction.md §3). */
export const DEFAULT_THEME: ThemeId = 'scribble'

export function isThemeId(v: unknown): v is ThemeId {
  return typeof v === 'string' && (THEME_IDS as readonly string[]).includes(v)
}

/** Anything (synced state, localStorage, URL) → a known theme id; unknown → the default. */
export function parseThemeId(v: unknown): ThemeId {
  return isThemeId(v) ? v : DEFAULT_THEME
}
