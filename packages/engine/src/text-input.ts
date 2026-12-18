import { normalize } from './match.ts'
import { maskProfanity } from './text-filter.ts'

/** Control characters, zero-width and other invisible format characters (incl. bidi marks). */
const INVISIBLE = /[\p{Cc}\p{Cf}]/gu

export interface CleanEntry {
  /** Text to show (trimmed, single spaces, profanity masked, at most `maxLength` characters). */
  text: string
  /** Key for deduplication: normalised text (case, accents, punctuation, articles ignored). */
  key: string
  /** true when profanity was masked (the player is not blocked, see T4.2). */
  masked: boolean
}

/**
 * Text input pipeline for player-written entries (T4.2): strip invisibles, collapse
 * whitespace, cut to `maxLength` code points, mask (not block) profanity. null when nothing
 * readable is left. Rate limiting happens in the room (TokenBucket), deduplication via `key`.
 */
export function cleanEntry(raw: unknown, maxLength: number): CleanEntry | null {
  if (typeof raw !== 'string') return null
  const flat = raw.normalize('NFC').replace(INVISIBLE, ' ').replace(/\s+/g, ' ').trim()
  const cut = [...flat].slice(0, maxLength).join('').trim()
  if (cut === '') return null
  const text = maskProfanity(cut)
  // Entries without letters (emoji, punctuation) dedupe on their exact lowercase text.
  const key = normalize(cut) || cut.toLowerCase()
  return { text, key, masked: text !== cut }
}

/** Groups entries with the same dedupe key; keeps the first text and all authors in input order. */
export function dedupeEntries<T extends { key: string; text: string; author: string }>(
  entries: readonly T[],
): { key: string; text: string; authors: string[] }[] {
  const groups = new Map<string, { key: string; text: string; authors: string[] }>()
  for (const e of entries) {
    const g = groups.get(e.key)
    if (g) {
      if (!g.authors.includes(e.author)) g.authors.push(e.author)
    } else groups.set(e.key, { key: e.key, text: e.text, authors: [e.author] })
  }
  return [...groups.values()]
}
