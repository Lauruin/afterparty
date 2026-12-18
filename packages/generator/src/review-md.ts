import type { ItemProblem } from './items.ts'
import type { Finding } from './schemas.ts'

export type ReviewSummary = {
  slug: string
  date: string
  provider: string
  model: string
  itemCount: number
  /** Minor findings on kept items, with final item ids. */
  kept: Finding[]
  dropped: ItemProblem[]
  /** Validator errors and warnings of the written pack. */
  errors: string[]
  warnings: string[]
}

function itemLabel(item: unknown): string {
  if (item && typeof item === 'object') {
    const o = item as Record<string, unknown>
    const text = o.prompt ?? o.statement ?? o.word
    const type = typeof o.type === 'string' ? o.type : 'item'
    if (typeof text === 'string') return `${type}: "${text}"`
    return type
  }
  return 'answer'
}

/** review.md of an in-app run (same place as the review-pack skill's file). */
export function reviewMarkdown(s: ReviewSummary): string {
  const lines = [
    `# Review of ${s.slug} (${s.date})`,
    '',
    `Generated in the app with ${s.provider} / ${s.model}; every batch was checked by the validator and an independent review call.`,
    `Validator: ${s.errors.length} errors / ${s.warnings.length} warnings. Items written: ${s.itemCount}, dropped: ${s.dropped.length}.`,
    '',
    '## Check these first',
    '',
  ]
  if (s.kept.length === 0) lines.push('No open findings.')
  for (const f of s.kept) lines.push(`- [${f.severity}] ${f.itemId}: ${f.problem}`)
  lines.push('', '## Dropped items', '')
  if (s.dropped.length === 0) lines.push('None.')
  for (const d of s.dropped) lines.push(`- ${itemLabel(d.item)}: ${d.problems.join('; ')}`)
  if (s.errors.length + s.warnings.length > 0) {
    lines.push('', '## Validator', '')
    for (const e of s.errors) lines.push(`- error: ${e}`)
    for (const w of s.warnings) lines.push(`- warning: ${w}`)
  }
  return `${lines.join('\n')}\n`
}
