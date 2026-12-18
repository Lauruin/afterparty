import { describe, expect, it } from 'vitest'
import {
  answerShape,
  CATEGORY_STYLE,
  categoryStyle,
  colors,
  contrastRatio,
  MODE_CATEGORIES,
  pickAccent,
} from './tokens.ts'

describe('tokens', () => {
  it('maps option indices to shapes', () => {
    expect([0, 1, 2, 3, 4].map(answerShape)).toEqual([
      'circle',
      'triangle',
      'square',
      'star',
      'circle',
    ])
  })
  it('computes contrast', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 0)
  })
  it('picks a saturated, contrasting deck colour or the default', () => {
    expect(pickAccent(['#3cdcf4', '#0c142c'])).toBe('#0c142c')
    expect(pickAccent(['#ffffff', '#eeeeee'])).toBe(colors.defaultAccent)
  })
  it('has a distinct colour and symbol for every mode category', () => {
    const cats = MODE_CATEGORIES.map((c) => CATEGORY_STYLE[c])
    expect(new Set(cats.map((c) => c.color)).size).toBe(MODE_CATEGORIES.length)
    expect(new Set(cats.map((c) => c.symbol)).size).toBe(MODE_CATEGORIES.length)
    expect(categoryStyle('nope').color).toBe(colors.defaultAccent)
    expect(categoryStyle('speed')).toBe(CATEGORY_STYLE.speed)
  })
})
