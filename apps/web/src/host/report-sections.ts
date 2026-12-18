import type { SessionReport } from './report-text.ts'

/**
 * Data-driven analysis sections of the presenter report (T6.5, D73). Each section knows when it
 * has nothing to show, how it reads in Markdown and which CSV rows it contributes; the panel maps
 * the section id to a view (`ReportSectionViews`). A new section (coins, power-ups, bets, ...)
 * is one more entry here plus its view.
 */

export interface SectionContext {
  modeTitle: (id: string) => string
}

/** Long-format CSV row: one table that a spreadsheet pivot can slice by `section`. */
export interface CsvRow {
  section: string
  round: number | ''
  item: string
  concept: string
  label: string
  detail: string
  count: number | ''
  share: number | ''
}

export interface ReportSectionDef {
  id: 'misconceptions' | 'fooling' | 'heatmap' | 'followUps'
  /** Heading in the exported Markdown (English, like the rest of that file). */
  title: string
  /** i18n key of the heading in the panel. */
  titleKey: string
  isEmpty: (r: SessionReport) => boolean
  markdown: (r: SessionReport, ctx: SectionContext) => string[]
  csv: (r: SessionReport, ctx: SectionContext) => CsvRow[]
}

export type ReportSectionId = ReportSectionDef['id']

const pct = (r: number) => `${Math.round(r * 100)} %`
const cell = (s: string) => s.replace(/\|/g, '/').replace(/\s+/g, ' ')
const row = (p: Partial<CsvRow> & Pick<CsvRow, 'section'>): CsvRow => ({
  round: '',
  item: '',
  concept: '',
  label: '',
  detail: '',
  count: '',
  share: '',
  ...p,
})

function label(r: SessionReport, itemId: string): string {
  return r.itemLabels[itemId] ?? itemId
}

const KIND_LABEL: Record<string, string> = {
  lie: 'player lie',
  decoy: 'AI decoy',
  entry: 'player entry',
  seed: 'AI entry',
}

export const ANALYSIS_SECTIONS: readonly ReportSectionDef[] = [
  {
    id: 'misconceptions',
    title: 'Common wrong answers',
    titleKey: 'report.misconceptions',
    isEmpty: (r) => !r.analysis || r.analysis.misconceptions.length === 0,
    markdown: (r) =>
      (r.analysis?.misconceptions ?? []).flatMap((m) => [
        `- **${cell(label(r, m.itemId))}** (${m.itemId}, round ${m.roundIndex + 1}, ${pct(m.wrongShare)} wrong)`,
        ...m.wrong.map((w) => `  - "${cell(w.text)}": ${w.count} players (${pct(w.share)})`),
      ]),
    csv: (r) =>
      (r.analysis?.misconceptions ?? []).flatMap((m) =>
        m.wrong.map((w) =>
          row({
            section: 'wrong-answer',
            round: m.roundIndex + 1,
            item: m.itemId,
            label: label(r, m.itemId),
            detail: w.text,
            count: w.count,
            share: Math.round(w.share * 1000) / 1000,
          }),
        ),
      ),
  },
  {
    id: 'fooling',
    title: 'Best fooling lies',
    titleKey: 'report.fooling',
    isEmpty: (r) => !r.analysis || r.analysis.fooling.length === 0,
    markdown: (r, ctx) =>
      (r.analysis?.fooling ?? []).map(
        (f) =>
          `- "${cell(f.text)}" (${KIND_LABEL[f.kind] ?? f.kind}, ${ctx.modeTitle(f.modeId)}, round ${f.roundIndex + 1}): fooled ${f.fooled} (${pct(f.share)}), question: ${cell(label(r, f.itemId))}`,
      ),
    csv: (r) =>
      (r.analysis?.fooling ?? []).map((f) =>
        row({
          section: 'fooling',
          round: f.roundIndex + 1,
          item: f.itemId,
          label: label(r, f.itemId),
          detail: `${KIND_LABEL[f.kind] ?? f.kind}: ${f.text}`,
          count: f.fooled,
          share: Math.round(f.share * 1000) / 1000,
        }),
      ),
  },
  {
    id: 'heatmap',
    title: 'Concept heatmap (correct rate per concept and round)',
    titleKey: 'report.heatmap',
    isEmpty: (r) => !r.analysis || r.analysis.heatmap.rows.length === 0,
    markdown: (r) => {
      const h = r.analysis?.heatmap
      if (!h) return []
      const rounds = h.roundIndexes
      return [
        `| Concept | ${rounds.map((i) => `R${i + 1}`).join(' | ')} | All |`,
        `|---|${rounds.map(() => '---').join('|')}|---|`,
        ...h.rows.map((c) => {
          const cells = rounds.map((i) => {
            const x = c.cells.find((k) => k.roundIndex === i)
            return x ? `${pct(x.rate)} (${x.correct}/${x.judged})` : ''
          })
          return `| ${cell(c.name)} | ${cells.join(' | ')} | ${c.rate === null ? '' : pct(c.rate)} |`
        }),
      ]
    },
    csv: (r) =>
      (r.analysis?.heatmap.rows ?? []).flatMap((c) =>
        c.cells.map((x) =>
          row({
            section: 'concept',
            round: x.roundIndex + 1,
            concept: c.conceptId,
            label: c.name,
            detail: `${x.correct}/${x.judged}`,
            count: x.judged,
            share: Math.round(x.rate * 1000) / 1000,
          }),
        ),
      ),
  },
  {
    id: 'followUps',
    title: 'Suggested follow-up slides',
    titleKey: 'report.followUps',
    isEmpty: (r) => !r.analysis || r.analysis.followUps.length === 0,
    markdown: (r) => {
      const names = new Map((r.analysis?.heatmap.rows ?? []).map((c) => [c.conceptId, c.name]))
      return (r.analysis?.followUps ?? []).map(
        (s) =>
          `- Slide ${s.slide}${s.title ? ` "${cell(s.title)}"` : ''}: ${s.conceptIds.map((c) => names.get(c) ?? c).join(', ')} (${pct(s.rate)} correct)`,
      )
    },
    csv: (r) =>
      (r.analysis?.followUps ?? []).map((s) =>
        row({
          section: 'follow-up-slide',
          concept: s.conceptIds.join(' '),
          label: s.title ?? '',
          detail: `slide ${s.slide}`,
          count: s.slide,
          share: Math.round(s.rate * 1000) / 1000,
        }),
      ),
  },
]
