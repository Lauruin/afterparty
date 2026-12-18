import { type Issue, normalizeText } from '@afterparty/pack-schema'
import type { ImportContent } from './files.ts'

/**
 * Most character comparisons the validator's near-duplicate check (warning 9: Levenshtein over
 * every pair of prompts of similar length) may need for one import. It runs on the event loop;
 * this is about 4 s in the worst case, while a real pack (≤ 200 prompts of ≤ 140 characters) stays
 * far below. Without the cap, two items with 20,000-character prompts block the server for
 * about 20 s, and a few long `oddOneOut` / `ordering` / `matching` prompts (no length limit) for hours.
 */
export const MAX_DUPLICATE_CHECK_WORK = 150_000_000

/** Most items one import may hold (a big real pack has about 200). */
export const MAX_IMPORT_ITEMS = 2000
/**
 * Most evidence entries one import may hold (a real pack has one or two per item). Each quote is
 * searched in its normalised slide text: 400,000 of them on dense slides take about 16 s.
 */
export const MAX_IMPORT_EVIDENCE = 5000

/** The validator's prompt field per item type (`promptOf` in pack-schema validate.ts). */
const PROMPT_FIELD: Record<string, string> = {
  mcq: 'prompt',
  oddOneOut: 'prompt',
  ordering: 'prompt',
  matching: 'prompt',
  bluff: 'prompt',
  misconception: 'prompt',
  truefalse: 'statement',
  opinion: 'statement',
  term: 'word',
}

/** Shares `duplicateSimilarity` 0.85: pairs whose lengths differ by more than 15% are skipped. */
const LENGTH_TOLERANCE = 0.15

/** Normalised lengths of every prompt the duplicate check would compare. */
function promptLengths(content: ImportContent): number[] {
  const out: number[] = []
  for (const items of content.items.values()) {
    if (!Array.isArray(items)) continue
    for (const it of items) {
      if (typeof it !== 'object' || it === null) continue
      const rec = it as Record<string, unknown>
      const field = typeof rec.type === 'string' ? PROMPT_FIELD[rec.type] : undefined
      const text = field ? rec[field] : undefined
      if (typeof text === 'string') out.push(normalizeText(text).length)
    }
  }
  return out
}

/**
 * An upper bound of the duplicate check's work: the sum of `a × b` over the prompt pairs whose
 * lengths are close enough to be compared. Sorted lengths and prefix sums keep it O(n log n).
 */
export function duplicateCheckWork(content: ImportContent): number {
  const lengths = promptLengths(content).sort((a, b) => a - b)
  let work = 0
  let lo = 0
  let window = 0 // sum of lengths[lo..j-1]
  for (let j = 0; j < lengths.length; j++) {
    const b = lengths[j] as number
    while (lo < j && b - (lengths[lo] as number) > LENGTH_TOLERANCE * b + 1e-9) {
      window -= lengths[lo] as number
      lo++
    }
    work += b * window
    window += b
  }
  return work
}

/** Items and evidence entries of the content (anything that is not an item array counts 0). */
export function countItems(content: ImportContent): { items: number; evidence: number } {
  let items = 0
  let evidence = 0
  for (const list of content.items.values()) {
    if (!Array.isArray(list)) continue
    items += list.length
    for (const it of list) {
      const ev =
        typeof it === 'object' && it !== null ? (it as { evidence?: unknown }).evidence : null
      if (Array.isArray(ev)) evidence += ev.length
    }
  }
  return { items, evidence }
}

/** An import error when the validator would take too long on this content, else null. */
export function validationBudgetIssue(content: ImportContent): Issue | null {
  const tooLarge = (message: string): Issue => ({ code: 'import-too-large', message })
  const n = countItems(content)
  if (n.items > MAX_IMPORT_ITEMS) {
    return tooLarge(`${n.items} items: at most ${MAX_IMPORT_ITEMS} can be imported at once`)
  }
  if (n.evidence > MAX_IMPORT_EVIDENCE) {
    return tooLarge(
      `${n.evidence} evidence entries: at most ${MAX_IMPORT_EVIDENCE} (one or two per item are enough)`,
    )
  }
  if (duplicateCheckWork(content) > MAX_DUPLICATE_CHECK_WORK) {
    return tooLarge(
      'too many long prompts or statements to check for near-duplicates: shorten the long ones (questions fit on a projector) or send fewer items',
    )
  }
  return null
}
