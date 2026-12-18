import { describe, expect, it } from 'vitest'
import { detectDuplicates, hamming } from './duplicates.ts'

describe('duplicates', () => {
  it('computes the Hamming distance', () => {
    expect(hamming(0b1011n, 0b0001n)).toBe(2)
  })
  it('marks the earlier page, resolves chains to the last page, requires a text prefix', () => {
    const r = detectDuplicates([
      { hash: 0n, text: 'A' },
      { hash: 1n, text: 'A\nB' },
      { hash: 3n, text: 'A\nB\nC' },
      { hash: 3n, text: 'Z' },
    ])
    expect(r).toEqual([3, 3, null, null])
  })
  it('ignores pages with a far hash', () => {
    expect(
      detectDuplicates([
        { hash: 0n, text: 'A' },
        { hash: 0xffffn, text: 'A' },
      ]),
    ).toEqual([null, null])
  })
})

describe('build steps with page-number footers', () => {
  it('ignores page numbers and allows a larger image distance when the text is a real prefix', () => {
    const a = { hash: 0n, text: 'Title\nFirst bullet here\n10 / 14' }
    const b = { hash: 0b1111111n, text: 'Title\nFirst bullet here\nSecond bullet\n11 / 14' }
    expect(detectDuplicates([a, b])).toEqual([2, null])
  })
  it('keeps the strict distance when there is almost no shared text', () => {
    const a = { hash: 0n, text: '3' }
    const b = { hash: 0b1111111n, text: '4' }
    expect(detectDuplicates([a, b])).toEqual([null, null])
  })
})
