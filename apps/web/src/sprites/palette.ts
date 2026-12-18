import { parseHex, type Rgba, toHex } from '@afterparty/sprites'

export const MAX_RECENT = 8

/** Colour from `#rrggbb`; black when the text is not a colour. */
export function hexToRgba(hex: string): Rgba {
  return parseHex(hex) ?? [0, 0, 0, 255]
}

/** Normalised `#rrggbb` (lowercase), alpha dropped. */
export function normalizeHex(hex: string): string {
  const c = parseHex(hex)
  return c ? toHex([c[0], c[1], c[2], 255]).slice(0, 7).toLowerCase() : '#000000'
}

/** Recent colours: newest first, no duplicates, nothing that is already in the fixed palette. */
export function pushRecent(
  recent: readonly string[],
  hex: string,
  palette: readonly string[],
): string[] {
  const h = normalizeHex(hex)
  if (palette.some((p) => normalizeHex(p) === h)) return recent as string[]
  if (recent[0] === h) return recent as string[]
  return [h, ...recent.filter((r) => r !== h)].slice(0, MAX_RECENT)
}
