import { describe, expect, it } from 'vitest'
import { contrastRatio, hexToRgb } from '../color.ts'
import { minVisionDistance } from '../cvd.ts'
import { ANSWER_SHAPES, MODE_CATEGORIES } from '../vocab.ts'
import { getActiveTheme, readableOn, resolveColor, setActiveTheme } from './active-theme.ts'
import { colorVarName, resolveCssVars, themeCssVars } from './css-vars.ts'
import { DEFAULT_THEME, isThemeId, parseThemeId, THEME_IDS } from './ids.ts'
import { THEMES, themeTokens } from './registry.ts'
import { COLOR_TOKENS, LARGE_PAIRS, TEXT_PAIRS } from './types.ts'

const isHex = (v: string) => hexToRgb(v) !== null && v.startsWith('#')

describe('theme ids', () => {
  it('parses known ids and falls back to the default', () => {
    expect(parseThemeId('clean')).toBe('clean')
    expect(parseThemeId('scribble')).toBe('scribble')
    expect(parseThemeId('neon')).toBe('neon')
    for (const v of ['', 'CLEAN', 'neon-x', 7, null, undefined, {}]) {
      expect(parseThemeId(v)).toBe(DEFAULT_THEME)
    }
    expect(isThemeId('clean')).toBe(true)
    expect(isThemeId('nope')).toBe(false)
  })
  it('has a token set for every id, keyed by its own id', () => {
    expect(Object.keys(THEMES).sort()).toEqual([...THEME_IDS].sort())
    for (const id of THEME_IDS) expect(THEMES[id].id).toBe(id)
    expect(themeTokens('garbage')).toBe(THEMES[DEFAULT_THEME])
  })
})

describe.each(THEME_IDS)('theme %s', (id) => {
  const t = THEMES[id]
  it('defines every colour role, answer and category colour as #RRGGBB', () => {
    for (const k of COLOR_TOKENS) expect(isHex(t.colors[k]), k).toBe(true)
    for (const s of ANSWER_SHAPES) expect(isHex(t.answers[s]), s).toBe(true)
    for (const c of MODE_CATEGORIES) expect(isHex(t.categories[c]), c).toBe(true)
  })
  it('keeps answer and category colours distinct', () => {
    expect(new Set(ANSWER_SHAPES.map((s) => t.answers[s])).size).toBe(ANSWER_SHAPES.length)
    expect(new Set(MODE_CATEGORIES.map((c) => t.categories[c])).size).toBe(MODE_CATEGORIES.length)
  })
  it.each(TEXT_PAIRS)('text %s on %s reaches 4.5:1', (fg, bg) => {
    expect(contrastRatio(t.colors[fg], t.colors[bg])).toBeGreaterThanOrEqual(4.5)
  })
  it.each(LARGE_PAIRS)('mark %s on %s reaches 3:1', (fg, bg) => {
    expect(contrastRatio(t.colors[fg], t.colors[bg])).toBeGreaterThanOrEqual(3)
  })
  it.each(['card', 'paper'] as const)('control edge line on %s reaches 3:1 (WCAG 1.4.11)', (bg) => {
    // Inputs, chips and secondary buttons are drawn by their `line` edge alone.
    expect(contrastRatio(t.colors.line, t.colors[bg])).toBeGreaterThanOrEqual(3)
  })
  it('has a readable label colour on every answer colour (labels on solid answer fills)', () => {
    for (const s of ANSWER_SHAPES) {
      const label = resolveColor(readableOn(t.answers[s], t), t)
      expect(contrastRatio(label, t.answers[s]), s).toBeGreaterThanOrEqual(4.5)
    }
  })
  it('keeps answer colours apart for colour-blind players (simulated, ΔE ≥ 15)', () => {
    // Okabe–Ito reaches 16; the shapes carry the meaning, the colours must still not merge.
    expect(minVisionDistance(ANSWER_SHAPES.map((s) => t.answers[s]))).toBeGreaterThanOrEqual(15)
  })
  it('has sane fonts, strokes and motion', () => {
    expect(t.font.body).toMatch(/sans-serif$/)
    expect(t.font.heading).toMatch(/sans-serif$/)
    expect(t.stroke.ui).toBeGreaterThanOrEqual(1.5)
    expect(t.stroke.figure).toBeGreaterThanOrEqual(t.stroke.ui)
    expect(t.font.numeric).toMatch(/(sans-serif|monospace)$/)
    expect(t.glow).toBeGreaterThanOrEqual(0)
    expect(t.glow).toBeLessThanOrEqual(16)
    expect(t.tint).toBeGreaterThan(0)
    expect(t.tint).toBeLessThan(0.5)
    // Combined with borders in one box-shadow list, so 'none' would break it.
    expect(t.elevation).not.toBe('none')
    // Line boil is a hand-drawn effect only.
    if (t.render === 'crisp') expect(t.motion.boil).toBe(false)
  })
  it('emits a CSS variable for every token', () => {
    const vars = themeCssVars(t)
    for (const k of COLOR_TOKENS) expect(vars[colorVarName(k)]).toBe(t.colors[k])
    for (const s of ANSWER_SHAPES) expect(vars[`--answer-${s}`]).toBe(t.answers[s])
    for (const c of MODE_CATEGORIES) expect(vars[`--category-${c}`]).toBe(t.categories[c])
    for (const v of Object.values(vars)) expect(v).not.toBe('')
    expect(vars['--accent']).toBe(t.colors.defaultAccent)
    expect(vars['--font-numeric']).toBe(t.font.numeric)
    expect(vars['--glow-size']).toBe(`${t.glow}px`)
  })
})

describe('css variables', () => {
  it('names roles in kebab case', () => {
    expect(colorVarName('paperDeep')).toBe('--paper-deep')
    expect(colorVarName('defaultAccent')).toBe('--default-accent')
  })
  it('resolves var() references and leaves unknown ones', () => {
    const vars = { '--ink': '#111111', '--card': '#FFFFFF' }
    expect(resolveCssVars('var(--ink)', vars)).toBe('#111111')
    expect(resolveCssVars('color-mix(in srgb, var(--ink) 20%, var(--card))', vars)).toBe(
      'color-mix(in srgb, #111111 20%, #FFFFFF)',
    )
    expect(resolveCssVars('var(--nope)', vars)).toBe('var(--nope)')
    expect(resolveCssVars('#ABCDEF', vars)).toBe('#ABCDEF')
  })
})

describe('active theme', () => {
  it('switches, resolves colours for canvas and picks a readable label colour', () => {
    expect(getActiveTheme().id).toBe(DEFAULT_THEME)
    setActiveTheme('clean')
    expect(getActiveTheme().id).toBe('clean')
    expect(resolveColor('var(--paper)')).toBe(THEMES.clean.colors.paper)
    expect(resolveColor('var(--paper)', THEMES.scribble)).toBe(THEMES.scribble.colors.paper)
    // Dark fill → light label; light fill → ink.
    expect(readableOn('var(--default-accent)')).toBe('var(--card)')
    expect(readableOn('var(--note)')).toBe('var(--ink)')
    expect(readableOn('#FFFFFF')).toBe('var(--ink)')
    // Dark theme: the card (near black) reads better on bright fills, ink on dark ones.
    setActiveTheme('neon')
    expect(readableOn('var(--default-accent)')).toBe('var(--card)')
    expect(readableOn('var(--paper-deep)')).toBe('var(--ink)')
    setActiveTheme('nope')
    expect(getActiveTheme().id).toBe(DEFAULT_THEME)
  })
})
