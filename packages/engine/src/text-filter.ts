import {
  asteriskCensorStrategy,
  DataSet,
  englishDataset,
  englishRecommendedTransformers,
  RegExpMatcher,
  TextCensor,
} from 'obscenity'
import { germanProfanityDataset } from './profanity-de.ts'

export const MAX_NAME_LENGTH = 16

/** Extra word lists for other languages (hook): pass `extraWords` to `maskProfanity`. */
export type ExtraWords = ReadonlyArray<DataSet<unknown>>

function buildMatcher(extra: ExtraWords = []): RegExpMatcher {
  const ds = new DataSet<unknown>().addAll(englishDataset).addAll(germanProfanityDataset)
  for (const e of extra) ds.addAll(e)
  return new RegExpMatcher({ ...ds.build(), ...englishRecommendedTransformers })
}

const defaultMatcher = buildMatcher()
const censor = new TextCensor().setStrategy(asteriskCensorStrategy())

/** Replaces profane words (English + German + `extraWords`) with asterisks. */
export function maskProfanity(text: string, extraWords?: ExtraWords): string {
  const matcher = extraWords && extraWords.length > 0 ? buildMatcher(extraWords) : defaultMatcher
  const matches = matcher.getAllMatches(text, true)
  return matches.length === 0 ? text : censor.applyTo(text, matches)
}

/** Control characters, zero-width and other invisible format characters (incl. bidi marks). */
const INVISIBLE = /[\p{Cc}\p{Cf}]/gu

/** Trim, strip invisibles, collapse spaces, mask profanity, max 16 characters. null when empty. */
export function sanitizeName(raw: string, extraWords?: ExtraWords): string | null {
  const cleaned = raw
    .replace(/[\t\n\r]+/g, ' ')
    .replace(INVISIBLE, '')
    .replace(/\s+/gu, ' ')
    .trim()
  if (cleaned === '') return null
  const masked = maskProfanity(cleaned, extraWords)
  const cut = Array.from(masked).slice(0, MAX_NAME_LENGTH).join('').trim()
  return cut === '' ? null : cut
}

/** Appends " 2", " 3", ... until the name is not in `existing` (case-insensitive). Stays ≤ 16 chars. */
export function uniqueName(name: string, existing: readonly string[]): string {
  const taken = new Set(existing.map((n) => n.toLocaleLowerCase()))
  if (!taken.has(name.toLocaleLowerCase())) return name
  for (let n = 2; ; n++) {
    const suffix = ` ${n}`
    const base = Array.from(name)
      .slice(0, MAX_NAME_LENGTH - suffix.length)
      .join('')
      .trimEnd()
    const candidate = base + suffix
    if (!taken.has(candidate.toLocaleLowerCase())) return candidate
  }
}
