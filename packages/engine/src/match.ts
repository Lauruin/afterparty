/**
 * Fuzzy answer matching, architecture §7.4.
 *
 * German umlaut decision: `ä ö ü` are ambiguous in practice ("Übersetzung" is often typed
 * "Uebersetzung" or "Ubersetzung"). `normalizeVariants` therefore returns up to two forms:
 *   1. diacritics stripped (ä→a, ö→o, ü→u), which is what `normalize` returns, and
 *   2. umlauts expanded (ä→ae, ö→oe, ü→ue).
 * A guess matches when ANY guess variant matches ANY answer variant. We deliberately do not
 * fold plain "ae/oe/ue" into "a/o/u" in the text itself, as that would corrupt words like
 * "queen" or "Israel". `ß→ss`, `æ→ae`, `ø→o`, `œ→oe` are always applied.
 */
import { distance } from 'fastest-levenshtein'

const ARTICLES = new Set([
  // en
  'the',
  'a',
  'an',
  // de
  'der',
  'die',
  'das',
  'ein',
  'eine',
  'einen',
  'einem',
  // fr
  'le',
  'la',
  'les',
  'un',
  'une',
  // es
  'el',
  'los',
])

function clean(s: string): string {
  const stripped = s
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/ß/g, 'ss')
    .replace(/æ/g, 'ae')
    .replace(/œ/g, 'oe')
    .replace(/ø/g, 'o')
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/\s+/gu, ' ')
    .trim()
  const words = stripped.split(' ')
  if (words.length > 1 && ARTICLES.has(words[0] as string)) return words.slice(1).join(' ')
  return stripped
}

/** All normalised forms (see the umlaut decision above). First entry equals `normalize(s)`. */
export function normalizeVariants(s: string): string[] {
  // NFC first so that decomposed "u" + combining diaeresis counts as ü too.
  const lower = s.normalize('NFC').toLocaleLowerCase()
  const a = clean(lower)
  const expanded = lower.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue')
  const b = clean(expanded)
  return a === b ? [a] : [a, b]
}

/** Lowercase, strip diacritics, ß/æ/ø folding, drop punctuation, collapse spaces, drop one leading article. */
export function normalize(s: string): string {
  return normalizeVariants(s)[0] as string
}

function compare(g: string, a: string, maxDist: (len: number) => number, minLen: number): boolean {
  if (g === '' || a === '') return false
  if (g === a) return true
  if (g.replace(/ /g, '') === a.replace(/ /g, '')) return true
  if (a.length < minLen) return false
  return distance(g, a) <= maxDist(a.length)
}

function anyMatch(
  guess: string,
  answers: readonly string[],
  maxDist: (len: number) => number,
  minLen: number,
): boolean {
  const gs = normalizeVariants(guess)
  for (const answer of answers) {
    for (const a of normalizeVariants(answer)) {
      for (const g of gs) if (compare(g, a, maxDist, minLen)) return true
    }
  }
  return false
}

/** Exact (normalised), space-insensitive, or typo-tolerant (distance ≤ floor(len/6), len ≥ 5). */
export function isMatch(guess: string, answers: readonly string[]): boolean {
  return anyMatch(guess, answers, (len) => Math.floor(len / 6), 5)
}

/** Looser check for a private "close!" hint: distance ≤ floor(len/3). Includes matches. */
export function isClose(guess: string, answers: readonly string[]): boolean {
  return anyMatch(guess, answers, (len) => Math.floor(len / 3), 0)
}
