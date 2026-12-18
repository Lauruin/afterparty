import { describe, expect, it } from 'vitest'
import { analysedReport } from './report-fixture.ts'
import {
  calibrationLine,
  heatBand,
  paceLine,
  problemItems,
  reportMarkdown,
  type SessionReport,
} from './report-text.ts'

const report: SessionReport = {
  code: 'ABCD',
  packSlug: 'demo',
  packTitle: 'Demo',
  settings: { timeScale: 1, qteEnabled: true, phoneAnswerText: false },
  startedAt: '2026-12-16T10:00:00.000Z',
  summary: {
    playerCount: 3,
    answered: 4,
    correctRate: 0.5,
    noAnswer: 2,
    rounds: [
      {
        roundIndex: 0,
        modeId: 'label-it',
        itemCount: 2,
        skipped: false,
        answered: 4,
        correctRate: 0.5,
        noAnswer: 2,
        timeoutRate: 1 / 3,
      },
    ],
    items: [
      {
        itemId: 'lbl-001',
        roundIndex: 0,
        modeId: 'label-it',
        answered: 1,
        judged: 1,
        correct: 0,
        correctRate: 0,
        noAnswer: 2,
      },
      {
        itemId: 'lbl-002',
        roundIndex: 0,
        modeId: 'label-it',
        answered: 3,
        judged: 3,
        correct: 3,
        correctRate: 1,
        noAnswer: 0,
      },
    ],
  },
  itemLabels: { 'lbl-001': 'slide 4', 'lbl-002': 'slide 5' },
  feedback: [{ name: 'Ann', text: 'More time | please', rating: 4, at: 0 }],
  events: [{ at: '2026-12-16T10:05:00.000Z', text: 'session finished' }],
}

describe('reportMarkdown', () => {
  it('lists rounds, problem items, feedback and logs', () => {
    const md = reportMarkdown(report, (id) => id.toUpperCase(), [{ at: 0, text: 'joined room' }])
    expect(md).toContain('| 1 | LABEL-IT (label-it) | 2 | 50 % | 2 (33 %) |')
    expect(md).toContain('| 1 | lbl-001 | slide 4 | 0 % | 2 |')
    expect(md).not.toContain('lbl-002 |')
    expect(md).toContain('**Ann** (★★★★): More time | please')
    expect(md).toContain('session finished')
    expect(md).toContain('joined room')
  })
  it('adds the live pace changes only when there were any (T7.16)', () => {
    expect(paceLine(undefined)).toBeNull()
    expect(paceLine({ start: 1, current: 1, changes: [] })).toBeNull()
    const pace = {
      start: 1,
      current: 2,
      changes: [
        { at: '2026-12-17T10:00:00.000Z', from: 1, to: 1.5, phase: 'round/answer' },
        { at: '2026-12-17T10:01:00.000Z', from: 1.5, to: 2, phase: 'map' },
      ],
    }
    expect(paceLine(pace)).toBe('- Pace changed live: ×1 → ×1.5 (round/answer) → ×2 (map)')
    expect(reportMarkdown({ ...report, pace }, (id) => id, [])).toContain('×1.5 (round/answer)')
  })
  it('problemItems ranks time-outs first', () => {
    expect(problemItems(report).map((i) => i.itemId)).toEqual(['lbl-001'])
  })
})

describe('analysis in the markdown', () => {
  it('adds the analysis sections and omits an empty host log', () => {
    const md = reportMarkdown(analysedReport, (id) => id, [])
    expect(md).toContain('## Common wrong answers')
    expect(md).toContain('## Best fooling lies')
    expect(md).toContain('## Concept heatmap')
    expect(md).toContain('## Suggested follow-up slides')
    expect(md).not.toContain('## Host connection log')
  })
  it('skips the sections for reports without analysis', () => {
    const md = reportMarkdown({ ...analysedReport, analysis: undefined }, (id) => id, [])
    expect(md).not.toContain('Common wrong answers')
  })
})

describe('heatBand', () => {
  it('splits at 40 % and 70 %', () => {
    expect([0, 0.39, 0.4, 0.69, 0.7, 1].map(heatBand)).toEqual([
      'low',
      'low',
      'mid',
      'mid',
      'high',
      'high',
    ])
  })
})

describe('calibration (T6.3)', () => {
  const calibration = {
    answers: 6,
    avgConfidence: 2.17,
    accuracy: 0.5,
    byLevel: [
      { confidence: 1 as const, answers: 1, accuracy: 1 },
      { confidence: 2 as const, answers: 0, accuracy: null },
      { confidence: 3 as const, answers: 5, accuracy: 0.4 },
    ],
  }
  it('reads as one line and skips empty levels', () => {
    expect(calibrationLine(calibration)).toBe(
      '- All-in calibration: average confidence 2.17× · 50 % correct over 6 answers (1×: 100 % of 1, 3×: 40 % of 5)',
    )
    expect(calibrationLine(null)).toBeNull()
    expect(calibrationLine(undefined)).toBeNull()
  })
  it('is in the markdown only when there was an all-in round', () => {
    expect(reportMarkdown({ ...report, calibration }, (id) => id, [])).toContain(
      'All-in calibration',
    )
    expect(reportMarkdown(report, (id) => id, [])).not.toContain('All-in calibration')
  })
})
