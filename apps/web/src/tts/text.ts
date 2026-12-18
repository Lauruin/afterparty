/** Choosing and cleaning the text that is read aloud (T7.11). Pure. */

/** Long enough for a rules line or a question, short enough to never drone on. */
export const MAX_SPOKEN_CHARS = 360

/**
 * Plain speakable text: markup and emphasis marks removed, blanks ("____") spoken as a pause,
 * whitespace collapsed, cut at a word boundary (with an ellipsis) beyond `max`.
 */
export function cleanForSpeech(raw: string, max = MAX_SPOKEN_CHARS): string {
  const text = raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/_{2,}/g, ' … ')
    .replace(/[*`#~^|<>[\]{}]/g, ' ')
    .replace(/(^|\s)_+|_+(?=\s|$)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (text.length <= max) return text
  const cut = text.slice(0, max)
  const lastSpace = cut.lastIndexOf(' ')
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).replace(/[\s,;:.-]+$/, '')}…`
}

function endSentence(s: string): string {
  return /[.!?…]$/.test(s) ? s : `${s}.`
}

/** Round intro: the mode name, then its one-line rules. Empty when both are empty. */
export function introSpeech(title: string, rules: string): string {
  const parts = [cleanForSpeech(title), cleanForSpeech(rules)].filter(Boolean)
  return parts.map(endSentence).join(' ')
}
