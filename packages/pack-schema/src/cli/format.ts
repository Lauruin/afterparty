import type { Issue, PackStats, ValidationResult } from '../validate.ts'

type Style = (code: string, s: string) => string

function styler(color: boolean): Style {
  return (code, s) => (color ? `\u001b[${code}m${s}\u001b[0m` : s)
}

function bar(n: number, total: number, width = 20): string {
  const filled = total === 0 ? 0 : Math.round((n / total) * width)
  return '█'.repeat(filled) + '·'.repeat(width - filled)
}

function statsLines(s: PackStats, st: Style): string[] {
  const out: string[] = []
  const head = (t: string) => out.push('', st('1', t))
  const disabled = s.disabledCount > 0 ? `, ${s.disabledCount} disabled (not counted)` : ''
  out.push(st('1', `Items: ${s.itemCount} active${disabled}`))

  head('Per type')
  for (const [t, n] of Object.entries(s.perType))
    out.push(`  ${t.padEnd(14)} ${String(n).padStart(3)}`)

  head('Difficulty (1 easy .. 3 hard)')
  for (const d of [1, 2, 3] as const) {
    out.push(`  ${d}  ${bar(s.difficulty[d], s.itemCount)} ${String(s.difficulty[d]).padStart(3)}`)
  }

  head('Bloom')
  for (const [b, n] of Object.entries(s.bloom)) {
    out.push(`  ${b.padEnd(11)} ${bar(n, s.itemCount)} ${String(n).padStart(3)}`)
  }

  const mcq = s.perType.mcq
  head('mcq correct-answer position')
  for (const [i, n] of s.mcqCorrectPosition.entries()) {
    out.push(`  option ${i}  ${bar(n, mcq)} ${String(n).padStart(3)}`)
  }

  const tf = s.truefalse.true + s.truefalse.false
  head('truefalse balance')
  out.push(
    `  true ${s.truefalse.true}, false ${s.truefalse.false}${tf ? ` (${Math.round((100 * s.truefalse.true) / tf)}% true)` : ''}`,
  )

  head('Concepts (items per concept)')
  for (const c of s.concepts) {
    out.push(`  ${c.id}  ${String(c.items).padStart(3)}  [imp ${c.importance}] ${c.name}`)
  }

  head('Included slides without items')
  out.push(`  ${s.slidesWithoutItems.length ? s.slidesWithoutItems.join(', ') : 'none'}`)
  return out
}

function issueLines(title: string, issues: Issue[], code: string, st: Style): string[] {
  if (issues.length === 0) return []
  return [
    '',
    st(code, `${title} (${issues.length})`),
    ...issues.map((i) => `  ${st(code, '•')} [${i.code}] ${i.message}`),
  ]
}

/** Human-readable report for a validation result. */
export function formatReport(label: string, r: ValidationResult, color = false): string {
  const st = styler(color)
  const lines = [st('1', `Pack ${label}`)]
  lines.push(...issueLines('Errors', r.errors, '31', st))
  lines.push(...issueLines('Warnings', r.warnings, '33', st))
  if (r.stats) lines.push(...statsLines(r.stats, st))
  lines.push('')
  lines.push(
    r.errors.length > 0
      ? st('31;1', `FAILED: ${r.errors.length} error(s), ${r.warnings.length} warning(s)`)
      : st('32;1', `OK: 0 errors, ${r.warnings.length} warning(s)`),
  )
  return lines.join('\n')
}
