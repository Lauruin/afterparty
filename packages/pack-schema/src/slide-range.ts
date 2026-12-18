/**
 * Parses a slide selection like "1-5, 8, 10-12" into sorted unique slide numbers within
 * 1..max. Returns null when the text is not valid; an empty text means "all slides" ([]).
 */
export function parseSlideRange(text: string, max: number): number[] | null {
  const trimmed = text.trim()
  if (trimmed === '') return []
  const out = new Set<number>()
  for (const part of trimmed.split(/[,;\s]+/)) {
    if (part === '') continue
    const m = /^(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?$/.exec(part)
    if (!m) return null
    const a = Number(m[1])
    const b = m[2] === undefined ? a : Number(m[2])
    if (a < 1 || b < a || b > max) return null
    for (let i = a; i <= b; i++) out.add(i)
  }
  return [...out].sort((x, y) => x - y)
}

/** The inverse of `parseSlideRange`: `[1, 2, 3, 8]` → `"1-3, 8"` (sorted, duplicates dropped). */
export function formatSlideRange(slides: readonly number[]): string {
  const sorted = [...new Set(slides)].sort((a, b) => a - b)
  const parts: string[] = []
  let i = 0
  while (i < sorted.length) {
    const first = sorted[i] as number
    let last = first
    while (sorted[i + 1] === last + 1) {
      last += 1
      i += 1
    }
    parts.push(first === last ? String(first) : `${first}-${last}`)
    i += 1
  }
  return parts.join(', ')
}
