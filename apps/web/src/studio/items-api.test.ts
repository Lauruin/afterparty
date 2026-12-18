import { describe, expect, it } from 'vitest'
import {
  changedTexts,
  editableFields,
  groupByType,
  itemTitle,
  mergePatch,
  type ReviewedItem,
  type ReviewRow,
  warningParts,
} from './items-api.ts'

const item = (over: Partial<ReviewedItem>): ReviewedItem => ({
  id: 'mcq-001',
  type: 'mcq',
  conceptIds: ['c1'],
  difficulty: 1,
  slideRefs: [1],
  evidence: [],
  explanation: 'Because.',
  origin: 'ai',
  prompt: 'Why?',
  options: ['a', 'b', 'c'],
  ...over,
})
const row = (over: Partial<ReviewedItem>, disabled = false): ReviewRow => ({
  item: item(over),
  disabled,
  patch: {},
})

describe('items-api helpers', () => {
  it('lists only string fields that can be edited', () => {
    expect(editableFields(item({})).map((f) => f.field)).toEqual(['prompt', 'explanation'])
    expect(editableFields(item({ type: 'term', prompt: undefined, word: 'gear' }))[0]).toEqual({
      field: 'word',
      value: 'gear',
    })
  })

  it('names an item by prompt, statement or word', () => {
    expect(itemTitle(item({}))).toBe('Why?')
    expect(itemTitle(item({ prompt: undefined, statement: 'S' }))).toBe('S')
    expect(itemTitle(item({ prompt: undefined }))).toBe('mcq-001')
  })

  it('groups by type and counts disabled', () => {
    const groups = groupByType([
      row({}),
      row({ id: 'tf-001', type: 'truefalse' }, true),
      row({ id: 'mcq-002' }, true),
    ])
    expect(groups.map((g) => [g.type, g.rows.length, g.disabled])).toEqual([
      ['mcq', 2, 1],
      ['truefalse', 1, 1],
    ])
  })

  it('finds changed texts and ignores blanks and unchanged', () => {
    const it1 = item({})
    expect(changedTexts(it1, { prompt: 'Why?', explanation: '  New. ' })).toEqual({
      explanation: 'New.',
    })
    expect(changedTexts(it1, { prompt: '   ' })).toEqual({})
  })

  it('merges earlier edits with new ones', () => {
    expect(mergePatch({ prompt: 'A', n: 1 }, { explanation: 'B' })).toEqual({
      prompt: 'A',
      explanation: 'B',
    })
  })

  it('splits warnings', () => {
    expect(warningParts('director.warning.slotDropped:finale')).toEqual({
      key: 'director.warning.slotDropped',
      arg: 'finale',
    })
    expect(warningParts('director.warning.noRounds').arg).toBe('')
  })
})
