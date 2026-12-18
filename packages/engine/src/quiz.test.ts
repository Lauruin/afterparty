import type { Item } from '@afterparty/pack-schema'
import { describe, expect, it } from 'vitest'
import { publicQuestion, toQuestion } from './quiz.ts'

const common = {
  conceptIds: ['c-01'],
  difficulty: 2 as const,
  bloom: 'remember' as const,
  slideRefs: [3],
  evidence: [{ slide: 3, quote: 'x' }],
  explanation: 'Because.',
  origin: 'ai' as const,
}

describe('toQuestion', () => {
  it('maps mcq, truefalse and oddOneOut', () => {
    const mcq = toQuestion({
      ...common,
      id: 'mcq-001',
      type: 'mcq',
      prompt: 'Q?',
      options: ['a', 'b', 'c', 'd'],
      correctIndex: 2,
    } as Item)
    expect(mcq?.correctIndex).toBe(2)
    expect(mcq?.slide).toBe(3)
    const tf = toQuestion({
      ...common,
      id: 'tf-001',
      type: 'truefalse',
      statement: 'S',
      isTrue: false,
    } as Item)
    expect(tf?.options).toEqual(['true', 'false'])
    expect(tf?.correctIndex).toBe(1)
    const odd = toQuestion({
      ...common,
      id: 'odd-001',
      type: 'oddOneOut',
      prompt: 'P',
      options: ['a', 'b', 'c', 'd'],
      oddIndex: 3,
      reason: 'R',
    } as Item)
    expect(odd?.reason).toBe('R')
    expect(
      toQuestion({ ...common, id: 'puz-001', type: 'puzzle', slide: 3, cols: 3, rows: 2 } as Item),
    ).toBeNull()
  })
  it('strips secrets in the public part', () => {
    const q = toQuestion({
      ...common,
      id: 'mcq-001',
      type: 'mcq',
      prompt: 'Q?',
      options: ['a', 'b', 'c', 'd'],
      correctIndex: 2,
    } as Item)
    const pub = publicQuestion(q!) as Record<string, unknown>
    expect(pub.correctIndex).toBeUndefined()
    expect(pub.explanation).toBeUndefined()
  })
})
