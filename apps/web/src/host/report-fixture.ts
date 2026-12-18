import type { SessionReport } from './report-text.ts'

/** Shared test report with analysis data (T6.5). */
export const analysedReport: SessionReport = {
  code: 'ABCD',
  packSlug: 'demo',
  packTitle: 'Demo',
  settings: { timeScale: 1, qteEnabled: true, phoneAnswerText: false },
  startedAt: '2026-12-16T10:00:00.000Z',
  summary: {
    playerCount: 4,
    answered: 6,
    correctRate: 0.5,
    noAnswer: 1,
    rounds: [],
    items: [
      {
        itemId: 'mcq-1',
        roundIndex: 0,
        modeId: 'pop-quiz',
        answered: 4,
        judged: 4,
        correct: 1,
        correctRate: 0.25,
        noAnswer: 0,
      },
    ],
  },
  itemLabels: { 'mcq-1': 'Which | layer?', 'bluff-1': 'The ____ is blue' },
  analysis: {
    misconceptions: [
      {
        itemId: 'mcq-1',
        roundIndex: 0,
        answered: 4,
        wrongShare: 0.75,
        wrong: [{ text: 'Transport', count: 3, share: 0.75 }],
      },
    ],
    fooling: [
      {
        itemId: 'bluff-1',
        roundIndex: 1,
        modeId: 'fake-out',
        text: '=SUM(A1)',
        kind: 'lie',
        fooled: 2,
        share: 0.5,
      },
    ],
    heatmap: {
      roundIndexes: [0, 1],
      rows: [
        {
          conceptId: 'c1',
          name: 'Layers, OSI',
          importance: 3,
          cells: [{ roundIndex: 0, judged: 4, correct: 1, rate: 0.25 }],
          judged: 4,
          correct: 1,
          rate: 0.25,
        },
      ],
    },
    followUps: [{ slide: 7, title: 'Layers', conceptIds: ['c1'], rate: 0.25 }],
  },
  feedback: [],
  events: [],
}
