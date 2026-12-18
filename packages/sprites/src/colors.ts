export type Rgba = readonly [number, number, number, number]

/** `#rgb`, `#rrggbb` or `#rrggbbaa` (leading `#` optional) to RGBA; null when invalid. */
export function parseHex(hex: string): Rgba | null {
  let h = hex.trim().replace(/^#/, '')
  if (!/^[0-9a-fA-F]+$/.test(h)) return null
  if (h.length === 3) h = [...h].map((c) => c + c).join('')
  if (h.length !== 6 && h.length !== 8) return null
  const n = (i: number) => Number.parseInt(h.slice(i, i + 2), 16)
  return [n(0), n(2), n(4), h.length === 8 ? n(6) : 255]
}

/** RGBA to lowercase `#rrggbb` (`#rrggbbaa` when alpha is not 255). Channels are clamped and rounded. */
export function toHex(rgba: Rgba): string {
  const c = (v: number) =>
    Math.max(0, Math.min(255, Math.round(v)))
      .toString(16)
      .padStart(2, '0')
  const [r, g, b, a = 255] = rgba
  return `#${c(r)}${c(g)}${c(b)}${a === 255 ? '' : c(a)}`
}

/** 16 muted, non-neon colours: ink, greys, paper and earthy hues. */
export const DEFAULT_PALETTE: readonly string[] = [
  '#1f1d2b',
  '#4a4458',
  '#8a8594',
  '#f2ecde',
  '#7b3f3a',
  '#c0584c',
  '#d98f5c',
  '#e3c36b',
  '#8a9a4b',
  '#4e7a58',
  '#4f8a8b',
  '#5b7fa6',
  '#4b4f86',
  '#8a6aa6',
  '#c47d9a',
  '#8c6446',
]
