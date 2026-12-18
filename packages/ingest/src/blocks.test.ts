import { describe, expect, it } from 'vitest'
import { mergeBlocks, type TextBox } from './blocks.ts'

const box = (str: string, x: number, y: number, w: number, h = 10): TextBox => ({ str, x, y, w, h })

describe('mergeBlocks', () => {
  it('joins items on one line, with a space only across a real gap', () => {
    const out = mergeBlocks([
      box('gear', 0, 0, 20),
      box('box', 20.5, 0, 15),
      box('ratio', 40, 0, 25),
    ])
    expect(out).toHaveLength(1)
    expect(out[0]?.text).toBe('gearbox ratio')
  })

  it('merges tightly stacked lines of equal size into one block', () => {
    const out = mergeBlocks([box('First line', 0, 0, 80), box('second line', 0, 12, 90)])
    expect(out).toHaveLength(1)
    expect(out[0]?.text).toBe('First line second line')
    expect(out[0]).toMatchObject({ x: 0, y: 0, w: 90, h: 22 })
  })

  it('joins hyphenation inside a block', () => {
    const out = mergeBlocks([box('the gear-', 0, 0, 60), box('box wears', 0, 12, 60)])
    expect(out[0]?.text).toBe('the gearbox wears')
  })

  it('keeps separated short labels apart and never merges across a big gap', () => {
    const out = mergeBlocks([
      box('Chain', 10, 10, 30),
      box('Cog', 10, 40, 20),
      box('Crank', 200, 12, 30),
    ])
    expect(out.map((b) => b.text)).toEqual(['Chain', 'Crank', 'Cog'])
  })

  it('does not merge lines with different font sizes', () => {
    const out = mergeBlocks([box('Title', 0, 0, 100, 30), box('body text', 0, 31, 100, 10)])
    expect(out).toHaveLength(2)
  })

  it('does not merge lines whose x-ranges barely overlap', () => {
    const out = mergeBlocks([box('left', 0, 0, 50), box('right side', 45, 12, 80)])
    expect(out).toHaveLength(2)
  })

  it('orders blocks top to bottom, left to right within a row, and drops empty items', () => {
    const out = mergeBlocks([
      box('B', 300, 101, 20),
      box('C', 0, 200, 20),
      box('A', 0, 100, 20),
      box('   ', 100, 100, 20),
    ])
    expect(out.map((b) => b.text)).toEqual(['A', 'B', 'C'])
  })

  it('returns nothing for no text', () => {
    expect(mergeBlocks([])).toEqual([])
  })
})
