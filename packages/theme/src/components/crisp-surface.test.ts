import { describe, expect, it } from 'vitest'
import { colors } from '../tokens.ts'
import { crispSurface } from './crisp-surface.ts'

describe('crispSurface', () => {
  it('draws a plain card with a hairline border', () => {
    expect(crispSurface({})).toEqual({
      background: colors.card,
      borderRadius: 'var(--radius-card)',
      boxShadow: `inset 0 0 0 var(--stroke-ui) ${colors.line}`,
    })
  })
  it('tints hachure fills and borders them in the same colour', () => {
    const s = crispSurface({ fill: colors.correct, raised: true })
    expect(s.background).toBe(`color-mix(in srgb, ${colors.correct} var(--tint), ${colors.card})`)
    expect(s.boxShadow).toBe(`inset 0 0 0 var(--stroke-ui) ${colors.correct}, var(--elevation)`)
  })
  it('fills solid without an outline unless a stroke is given', () => {
    expect(crispSurface({ fill: colors.note, fillStyle: 'solid' }).boxShadow).toBe('none')
    expect(
      crispSurface({ fill: colors.note, fillStyle: 'solid', stroke: colors.ink }).boxShadow,
    ).toBe(`inset 0 0 0 var(--stroke-ui) ${colors.ink}`)
  })
  it('adds a glow in the border colour, after border and elevation', () => {
    expect(crispSurface({ fill: colors.correct, raised: true, glow: true }).boxShadow).toBe(
      `inset 0 0 0 var(--stroke-ui) ${colors.correct}, var(--elevation), ` +
        `0 0 var(--glow-size) color-mix(in srgb, ${colors.correct} 55%, transparent)`,
    )
    expect(crispSurface({ glow: true }).boxShadow).toContain(`${colors.line} 55%`)
    expect(crispSurface({ fill: colors.note, fillStyle: 'solid', glow: true }).boxShadow).toBe(
      `0 0 var(--glow-size) color-mix(in srgb, ${colors.note} 55%, transparent)`,
    )
  })
})
