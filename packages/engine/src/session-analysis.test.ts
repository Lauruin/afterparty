import { describe, expect, it } from 'vitest'
import {
  type AnalysisInput,
  analyzeSession,
  conceptHeatmap,
  followUpSlides,
  foolingEntries,
  misconceptions,
  toReportItem,
} from './session-analysis.ts'
import type { AnswerLogEntry } from './types.ts'

function entry(p: Partial<AnswerLogEntry> & { itemId: string; playerId: string }): AnswerLogEntry {
  return {
    roundIndex: 0,
    modeId: 'pop-quiz',
    answer: null,
    correct: null,
    elapsedMs: 1000,
    points: 0,
    at: 0,
    ...p,
  }
}

const base: AnalysisInput = {
  rounds: [],
  log: [],
  items: [
    {
      itemId: 'mcq-1',
      conceptIds: ['c1'],
      slideRefs: [3],
      choices: { options: ['A', 'B', 'C', 'D'], correctIndex: 0 },
    },
    {
      itemId: 'mcq-2',
      conceptIds: ['c1', 'c2'],
      slideRefs: [4],
      choices: { options: ['X', 'Y', 'Z'], correctIndex: 1 },
    },
    { itemId: 'bluff-1', conceptIds: ['c2'], slideRefs: [9] },
  ],
  concepts: [
    { id: 'c1', name: 'One', importance: 3, slides: [3, 5] },
    { id: 'c2', name: 'Two', importance: 1, slides: [] },
    { id: 'c3', name: 'Unused', importance: 1, slides: [1] },
  ],
  slideTitles: { 3: 'Three' },
}

describe('misconceptions', () => {
  it('ranks wrong options with their share of all answers', () => {
    const log = [
      entry({ itemId: 'mcq-1', playerId: 'a', answer: 1, correct: false }),
      entry({ itemId: 'mcq-1', playerId: 'b', answer: 1, correct: false }),
      entry({ itemId: 'mcq-1', playerId: 'c', answer: 2, correct: false }),
      entry({ itemId: 'mcq-1', playerId: 'd', answer: 0, correct: true }),
    ]
    const [m] = misconceptions({ ...base, log })
    expect(m?.answered).toBe(4)
    expect(m?.wrongShare).toBe(0.75)
    expect(m?.wrong).toEqual([
      { text: 'B', count: 2, share: 0.5 },
      { text: 'C', count: 1, share: 0.25 },
    ])
  })

  it('ignores all-correct items, no-answers, bad indexes, other modes and non-choice items', () => {
    const log = [
      entry({ itemId: 'mcq-1', playerId: 'a', answer: 0, correct: true }),
      entry({ itemId: 'mcq-1', playerId: 'b', answer: null, elapsedMs: null }),
      entry({ itemId: 'mcq-1', playerId: 'c', answer: 9 }),
      entry({ itemId: 'mcq-2', playerId: 'a', answer: 0, modeId: 'spot-the-mistake' }),
      entry({ itemId: 'bluff-1', playerId: 'a', answer: 1 }),
    ]
    expect(misconceptions({ ...base, log })).toEqual([])
  })

  it('orders items by wrong share', () => {
    const log = [
      entry({ itemId: 'mcq-1', playerId: 'a', answer: 1 }),
      entry({ itemId: 'mcq-1', playerId: 'b', answer: 0 }),
      entry({ itemId: 'mcq-2', playerId: 'a', answer: 0 }),
    ]
    expect(misconceptions({ ...base, log }).map((m) => m.itemId)).toEqual(['mcq-2', 'mcq-1'])
  })
})

describe('foolingEntries', () => {
  const fake = (
    playerId: string,
    kind: string,
    text: string,
    extra: Partial<AnswerLogEntry> = {},
  ) => entry({ itemId: 'bluff-1', playerId, modeId: 'fake-out', answer: { kind, text }, ...extra })

  it('counts how many players picked each lie, not the truth', () => {
    const log = [
      fake('a', 'lie', 'moon'),
      fake('b', 'lie', 'moon'),
      fake('c', 'decoy', 'sun'),
      fake('d', 'truth', 'right'),
      fake('e', 'lie', 'x', { elapsedMs: null, answer: null }),
    ]
    const out = foolingEntries({ ...base, log })
    expect(out.map((o) => [o.text, o.kind, o.fooled, o.share])).toEqual([
      ['moon', 'lie', 2, 0.5],
      ['sun', 'decoy', 1, 0.25],
    ])
  })

  it('reads confidently-wrong picks and separates seeds from player entries', () => {
    const cw = (playerId: string, text: string, seed: boolean) =>
      entry({
        itemId: 'mis-1',
        playerId,
        modeId: 'confidently-wrong',
        answer: { entry: 'e1', text, seed },
      })
    const out = foolingEntries({
      ...base,
      log: [cw('a', 'mine', false), cw('b', 'mine', false), cw('c', 'ai', true)],
    })
    expect(out.map((o) => [o.text, o.kind, o.fooled])).toEqual([
      ['mine', 'entry', 2],
      ['ai', 'seed', 1],
    ])
  })

  it('ignores old logs without text and keeps at most two per item', () => {
    const old = entry({
      itemId: 'mis-1',
      playerId: 'a',
      modeId: 'confidently-wrong',
      answer: { entry: 'e0' },
    })
    const many = ['a', 'b', 'c'].map((t, i) => fake(`p${i}`, 'lie', t))
    expect(foolingEntries({ ...base, log: [old] })).toEqual([])
    expect(foolingEntries({ ...base, log: many })).toHaveLength(2)
  })
})

describe('conceptHeatmap', () => {
  it('computes rate per concept and round, skipping unjudged answers and unused concepts', () => {
    const log = [
      entry({ itemId: 'mcq-1', playerId: 'a', correct: true }),
      entry({ itemId: 'mcq-1', playerId: 'b', correct: false }),
      entry({ itemId: 'mcq-2', playerId: 'a', correct: false, roundIndex: 2 }),
      entry({ itemId: 'bluff-1', playerId: 'a', correct: null }),
    ]
    const h = conceptHeatmap({ ...base, log })
    expect(h.roundIndexes).toEqual([0, 2])
    expect(h.rows.map((r) => r.conceptId)).toEqual(['c1', 'c2'])
    expect(h.rows[0]).toMatchObject({ judged: 3, correct: 1 })
    expect(h.rows[0]?.cells).toEqual([
      { roundIndex: 0, judged: 2, correct: 1, rate: 0.5 },
      { roundIndex: 2, judged: 1, correct: 0, rate: 0 },
    ])
  })
})

describe('followUpSlides', () => {
  const rows = (rate: number, judged: number) => [
    { conceptId: 'c1', name: 'One', importance: 3 as const, cells: [], judged, correct: 0, rate },
  ]
  it('lists slides of weak concepts (concept slides + item refs) with titles', () => {
    const out = followUpSlides(base, rows(0.2, 5))
    expect(out.map((s) => s.slide)).toEqual([3, 4, 5])
    expect(out[0]).toMatchObject({ title: 'Three', conceptIds: ['c1'], rate: 0.2 })
  })
  it('ignores strong concepts and too little data', () => {
    expect(followUpSlides(base, rows(0.9, 5))).toEqual([])
    expect(followUpSlides(base, rows(0.1, 2))).toEqual([])
  })
  it('merges concepts per slide and puts the weakest first', () => {
    const r = [
      {
        conceptId: 'c1',
        name: 'One',
        importance: 3 as const,
        cells: [],
        judged: 4,
        correct: 1,
        rate: 0.25,
      },
      {
        conceptId: 'c2',
        name: 'Two',
        importance: 1 as const,
        cells: [],
        judged: 4,
        correct: 0,
        rate: 0,
      },
    ]
    const out = followUpSlides(base, r)
    expect(out.find((s) => s.slide === 4)).toMatchObject({ conceptIds: ['c1', 'c2'], rate: 0 })
    expect(out[0]?.rate).toBe(0)
  })
})

describe('toReportItem', () => {
  it('adds choices for choice items only', () => {
    const common = {
      conceptIds: ['c'],
      difficulty: 1,
      bloom: 'remember',
      slideRefs: [2],
      evidence: [],
      explanation: 'e',
      origin: 'ai',
    }
    const tf = toReportItem({
      ...common,
      id: 'tf-1',
      type: 'truefalse',
      statement: 's',
      isTrue: false,
    } as never)
    expect(tf.choices).toEqual({ options: ['true', 'false'], correctIndex: 1 })
    const b = toReportItem({ ...common, id: 'b-1', type: 'bluff' } as never)
    expect(b.choices).toBeUndefined()
  })
})

describe('analyzeSession', () => {
  it('is empty for an empty log', () => {
    expect(analyzeSession(base)).toEqual({
      misconceptions: [],
      fooling: [],
      heatmap: { roundIndexes: [], rows: [] },
      followUps: [],
    })
  })
})
