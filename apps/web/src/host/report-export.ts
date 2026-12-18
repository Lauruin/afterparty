import { ANALYSIS_SECTIONS, type CsvRow, type SectionContext } from './report-sections.ts'
import type { SessionReport } from './report-text.ts'

export const CSV_HEADER: readonly (keyof CsvRow)[] = [
  'section',
  'round',
  'item',
  'concept',
  'label',
  'detail',
  'count',
  'share',
]

/** One CSV field: quoted when needed; text starting like a spreadsheet formula gets a `'` prefix. */
export function csvField(v: string | number): string {
  let s = String(v)
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** Per-item rows every report has: correctness and time-outs. */
function itemRows(r: SessionReport): CsvRow[] {
  return r.summary.items.map((i) => ({
    section: 'item',
    round: i.roundIndex + 1,
    item: i.itemId,
    concept: '',
    label: r.itemLabels[i.itemId] ?? i.itemId,
    detail: `${i.correct}/${i.judged} correct, ${i.noAnswer} no answer`,
    count: i.judged,
    share: i.correctRate === null ? '' : Math.round(i.correctRate * 1000) / 1000,
  }))
}

/** One long-format CSV (RFC 4180, CRLF): items plus the rows of every analysis section. */
export function reportCsv(r: SessionReport, ctx: SectionContext): string {
  const rows = [
    ...itemRows(r),
    ...ANALYSIS_SECTIONS.filter((s) => !s.isEmpty(r)).flatMap((s) => s.csv(r, ctx)),
  ]
  const lines = [
    CSV_HEADER.join(','),
    ...rows.map((x) => CSV_HEADER.map((k) => csvField(x[k])).join(',')),
  ]
  return `${lines.join('\r\n')}\r\n`
}

/** The report as saved JSON (no player answers, see round-runner `report()`). */
export function reportJson(r: SessionReport): string {
  return `${JSON.stringify(r, null, 2)}\n`
}

/** `afterparty-ABCD-2026-12-16.<ext>` */
export function reportFileName(r: SessionReport, ext: 'md' | 'csv' | 'json'): string {
  return `afterparty-${r.code}-${r.startedAt.slice(0, 10)}.${ext}`
}

/** Browser download of a text file. */
export function downloadText(name: string, mime: string, content: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: `${mime};charset=utf-8` }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
