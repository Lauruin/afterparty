import type { Calibration, SessionAnalysis } from '@afterparty/engine'
import type { LogLine } from '../net/use-game.ts'
import { ANALYSIS_SECTIONS, type SectionContext } from './report-sections.ts'

/** The `report` host message (server round-runner `report()`, D51). */
export interface SessionReport {
  code: string
  packSlug: string
  packTitle: string
  settings: { timeScale: number; qteEnabled: boolean; phoneAnswerText: boolean }
  /** Live pace (T7.16, D92); absent in reports from older servers. */
  pace?: {
    start: number
    current: number
    changes: { at: string; from: number; to: number; phase: string }[]
  }
  startedAt: string
  summary: {
    playerCount: number
    answered: number
    correctRate: number | null
    noAnswer: number
    rounds: {
      roundIndex: number
      modeId: string
      itemCount: number
      skipped: boolean
      answered: number
      correctRate: number | null
      noAnswer: number
      timeoutRate: number
    }[]
    items: {
      itemId: string
      roundIndex: number
      modeId: string
      answered: number
      judged: number
      correct: number
      correctRate: number | null
      noAnswer: number
    }[]
  }
  /** Misconceptions, heatmap, follow-up slides (T6.5); absent in reports saved before it. */
  analysis?: SessionAnalysis
  /** All-in confidence vs accuracy (T6.3); null/absent without an all-in round. */
  calibration?: Calibration | null
  itemLabels: Record<string, string>
  feedback: { name: string; text: string; rating: number | null; at: number }[]
  events: { at: string; text: string }[]
}

export function pct(r: number | null): string {
  return r === null ? '–' : `${Math.round(r * 100)} %`
}

/** One Markdown line on all-in calibration (T6.3), or null without all-in answers. */
export function calibrationLine(c: Calibration | null | undefined): string | null {
  if (!c) return null
  const levels = c.byLevel
    .filter((l) => l.answers > 0)
    .map((l) => `${l.confidence}×: ${pct(l.accuracy)} of ${l.answers}`)
    .join(', ')
  return `- All-in calibration: average confidence ${c.avgConfidence}× · ${pct(c.accuracy)} correct over ${c.answers} answers (${levels})`
}

/** Items with the most players who ran out of time, then the lowest correct rate. */
export function problemItems(r: SessionReport, n = 8): SessionReport['summary']['items'] {
  return [...r.summary.items]
    .filter((i) => i.noAnswer > 0 || (i.correctRate !== null && i.correctRate < 0.5))
    .sort((a, b) => b.noAnswer - a.noAnswer || (a.correctRate ?? 1) - (b.correctRate ?? 1))
    .slice(0, n)
}

/**
 * Markdown for the presenter to paste into an issue or chat: summary, rounds, problem items,
 * player feedback, server events and this browser's connection log. No player answers.
 */
/** "- Pace: ×1 → ×1.5 (round/answer) → ×2 (map)"; null when it never changed. */
export function paceLine(p: SessionReport['pace']): string | null {
  if (!p || p.changes.length === 0) return null
  const steps = p.changes.map((c) => ` → ×${c.to} (${c.phase})`).join('')
  return `- Pace changed live: ×${p.start}${steps}`
}

export function reportMarkdown(
  r: SessionReport,
  modeTitle: SectionContext['modeTitle'],
  clientLog: LogLine[],
): string {
  const s = r.summary
  const lines: string[] = []
  lines.push(`# Afterparty session ${r.code}: ${r.packTitle}`)
  lines.push('')
  lines.push(`- Pack: \`${r.packSlug}\`, started ${r.startedAt}`)
  lines.push(
    `- Settings: time ×${r.settings.timeScale}, QTE ${r.settings.qteEnabled ? 'on' : 'off'}, answer text on phones ${r.settings.phoneAnswerText ? 'on' : 'off'}`,
  )
  lines.push(
    `- Players: ${s.playerCount} · answers: ${s.answered} · correct: ${pct(s.correctRate)} · no answer (timed out): ${s.noAnswer}`,
  )
  const pace = paceLine(r.pace)
  if (pace) lines.push(pace)
  const calibrated = calibrationLine(r.calibration)
  if (calibrated) lines.push(calibrated)
  lines.push('')
  lines.push('## Rounds')
  lines.push('')
  lines.push('| # | Mode | Items | Correct | No answer | Skipped |')
  lines.push('|---|---|---|---|---|---|')
  for (const x of s.rounds)
    lines.push(
      `| ${x.roundIndex + 1} | ${modeTitle(x.modeId)} (${x.modeId}) | ${x.itemCount} | ${pct(x.correctRate)} | ${x.noAnswer} (${pct(x.timeoutRate)}) | ${x.skipped ? 'yes' : ''} |`,
    )
  const problems = problemItems(r)
  if (problems.length > 0) {
    lines.push('')
    lines.push('## Questions with time-outs or low correctness')
    lines.push('')
    lines.push('| Round | Item | Question | Correct | No answer |')
    lines.push('|---|---|---|---|---|')
    for (const i of problems)
      lines.push(
        `| ${i.roundIndex + 1} | ${i.itemId} | ${(r.itemLabels[i.itemId] ?? '').replace(/\|/g, '/')} | ${pct(i.correctRate)} | ${i.noAnswer} |`,
      )
  }
  for (const section of ANALYSIS_SECTIONS) {
    if (section.isEmpty(r)) continue
    lines.push('')
    lines.push(`## ${section.title}`)
    lines.push('')
    lines.push(...section.markdown(r, { modeTitle }))
  }
  lines.push('')
  lines.push('## Player feedback')
  lines.push('')
  if (r.feedback.length === 0) lines.push('_none_')
  for (const f of r.feedback)
    lines.push(`- **${f.name}**${f.rating ? ` (${'★'.repeat(f.rating)})` : ''}: ${f.text || '–'}`)
  lines.push('')
  lines.push('## Server events')
  lines.push('')
  lines.push('```')
  for (const e of r.events) lines.push(`${e.at.slice(11, 23)} ${e.text}`)
  lines.push('```')
  if (clientLog.length > 0) {
    lines.push('')
    lines.push('## Host connection log')
    lines.push('')
    lines.push('```')
    for (const l of clientLog) lines.push(`${new Date(l.at).toISOString().slice(11, 23)} ${l.text}`)
    lines.push('```')
  }
  return `${lines.join('\n')}\n`
}

export type HeatBand = 'low' | 'mid' | 'high'

/** Colour-independent class of a correct rate (the heatmap also prints number and symbol). */
export function heatBand(rate: number): HeatBand {
  return rate < 0.4 ? 'low' : rate < 0.7 ? 'mid' : 'high'
}
