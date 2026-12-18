import { describe, expect, it } from 'vitest'
import { colors } from '../tokens.ts'
import { roughButtonColours } from './button-colours.ts'

describe('roughButtonColours', () => {
  it('keeps the colour of an enabled button', () => {
    expect(roughButtonColours('red', false, false)).toEqual({ stroke: colors.ink, fill: 'red' })
  })

  it('greys out a disabled button', () => {
    expect(roughButtonColours('red', true, false)).toEqual({
      stroke: colors.ghost,
      fill: colors.shadow,
    })
  })

  it('keeps the colour of the disabled, marked pick', () => {
    expect(roughButtonColours('red', true, true)).toEqual({ stroke: colors.ink, fill: 'red' })
  })

  it('leaves buttons without a fill unfilled', () => {
    expect(roughButtonColours(undefined, true, false).fill).toBeUndefined()
  })
})
