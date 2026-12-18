import { describe, expect, it } from 'vitest'
import {
  countItems,
  duplicateCheckWork,
  MAX_DUPLICATE_CHECK_WORK,
  MAX_IMPORT_EVIDENCE,
  MAX_IMPORT_ITEMS,
  validationBudgetIssue,
} from './budget.ts'
import type { ImportContent } from './files.ts'

const content = (items: Record<string, unknown>): ImportContent => ({
  pack: {},
  items: new Map(Object.entries(items)) as ImportContent['items'],
})

const odd = (prompt: string) => ({ type: 'oddOneOut', prompt })

describe('duplicateCheckWork', () => {
  it('sums a × b over prompt pairs of similar length only', () => {
    const work = duplicateCheckWork(
      content({
        mcq: [
          { type: 'mcq', prompt: 'a'.repeat(100) },
          { type: 'mcq', prompt: 'b'.repeat(90) },
          { type: 'mcq', prompt: 'c'.repeat(10) },
        ],
        term: [{ type: 'term', word: 'd'.repeat(10) }],
        truefalse: [{ type: 'truefalse', statement: 'e'.repeat(200) }],
      }),
    )
    // 100 with 90 (10% apart) and 10 with 10; 200 has no partner.
    expect(work).toBe(100 * 90 + 10 * 10)
  })

  it('ignores anything that is not an item with a prompt', () => {
    expect(
      duplicateCheckWork(
        content({ mcq: { not: 'an array' }, label: [null, 3, { type: 'label' }] }),
      ),
    ).toBe(0)
  })

  it('normalises like the validator (collapsed whitespace)', () => {
    const work = duplicateCheckWork(content({ oddOneOut: [odd(`a${' '.repeat(50)}b`), odd('ab')] }))
    expect(work).toBe(0)
  })
})

describe('validationBudgetIssue', () => {
  it('lets a big real pack through', () => {
    // 200 prompts between 60 and 140 characters: about as large as the guide's quotas allow.
    const items = Array.from({ length: 200 }, (_, i) => ({
      type: 'mcq',
      prompt: 'x'.repeat(60 + (i % 81)),
    }))
    expect(duplicateCheckWork(content({ mcq: items }))).toBeLessThan(MAX_DUPLICATE_CHECK_WORK / 2)
    expect(validationBudgetIssue(content({ mcq: items }))).toBeNull()
  })

  it('refuses two very long prompts and many long similar ones', () => {
    const long = 'y'.repeat(20_000)
    expect(validationBudgetIssue(content({ oddOneOut: [odd(long), odd(long)] }))?.code).toBe(
      'import-too-large',
    )
    const many = Array.from({ length: 2000 }, () => odd('z'.repeat(300)))
    expect(validationBudgetIssue(content({ oddOneOut: many }))?.code).toBe('import-too-large')
  })

  it('refuses too many items or evidence entries', () => {
    const many = Array.from({ length: MAX_IMPORT_ITEMS + 1 }, () => ({ type: 'label' }))
    expect(validationBudgetIssue(content({ label: many }))?.message).toMatch(/^2001 items/)
    const ev = Array.from({ length: MAX_IMPORT_EVIDENCE + 1 }, () => ({ slide: 1, quote: 'q' }))
    const one = content({ label: [{ type: 'label', evidence: ev }] })
    expect(countItems(one)).toEqual({ items: 1, evidence: MAX_IMPORT_EVIDENCE + 1 })
    expect(validationBudgetIssue(one)?.message).toMatch(/evidence entries/)
    expect(
      validationBudgetIssue(content({ label: [{ type: 'label', evidence: ev.slice(1) }] })),
    ).toBeNull()
  })
})
