import type { Item } from '@afterparty/pack-schema'

/** A choice question built from an mcq, truefalse or oddOneOut item (shared by quiz-style modes). */
export interface Question {
  itemId: string
  kind: 'mcq' | 'truefalse' | 'oddOneOut'
  prompt: string
  /** Option texts; for truefalse the client shows translated "True"/"False" instead. */
  options: string[]
  correctIndex: number
  explanation: string
  /** oddOneOut: why the odd one does not belong. */
  reason?: string
  slide: number | null
  difficulty: 1 | 2 | 3
  conceptIds: string[]
}

export function toQuestion(item: Item): Question | null {
  const base = {
    itemId: item.id,
    explanation: item.explanation,
    slide: item.slideRefs[0] ?? null,
    difficulty: item.difficulty,
    conceptIds: item.conceptIds,
  }
  switch (item.type) {
    case 'mcq':
      return {
        ...base,
        kind: 'mcq',
        prompt: item.prompt,
        options: [...item.options],
        correctIndex: item.correctIndex,
      }
    case 'truefalse':
      return {
        ...base,
        kind: 'truefalse',
        prompt: item.statement,
        options: ['true', 'false'],
        correctIndex: item.isTrue ? 0 : 1,
      }
    case 'oddOneOut':
      return {
        ...base,
        kind: 'oddOneOut',
        prompt: item.prompt,
        options: [...item.options],
        correctIndex: item.oddIndex,
        reason: item.reason,
      }
    default:
      return null
  }
}

/** Public part of a question (safe before reveal). */
export function publicQuestion(
  q: Question,
): Omit<Question, 'correctIndex' | 'explanation' | 'reason'> {
  const { correctIndex: _c, explanation: _e, reason: _r, ...rest } = q
  return rest
}
