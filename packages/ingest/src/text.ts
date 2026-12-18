// Text normalisation, docs/pack-format.md §2.1.

const LIGATURES: Record<string, string> = {
  '\uFB00': 'ff',
  '\uFB01': 'fi',
  '\uFB02': 'fl',
  '\uFB03': 'ffi',
  '\uFB04': 'ffl',
  '\uFB05': 'st',
  '\uFB06': 'st',
}

/** Expand ligatures, drop soft hyphens, collapse whitespace, trim. */
export function normaliseText(s: string): string {
  return s
    .replace(/[\uFB00-\uFB06]/g, (c) => LIGATURES[c] ?? c)
    .replace(/\u00AD/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Join the lines of one block. A line ending in a soft hyphen, or in a hyphen after a letter when
 * the next line starts with a lower-case letter, is joined without a space (and without the hyphen).
 */
export function joinLines(lines: string[]): string {
  let out = ''
  for (const raw of lines) {
    const line = raw.trim()
    if (line === '') continue
    if (out === '') {
      out = line
    } else if (out.endsWith('\u00AD')) {
      out = out.slice(0, -1) + line
    } else if (/\p{L}-$/u.test(out) && /^\p{Ll}/u.test(line)) {
      out = out.slice(0, -1) + line
    } else {
      out = `${out} ${line}`
    }
  }
  return normaliseText(out)
}
