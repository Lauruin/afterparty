import { describe, expect, it } from 'vitest'
import { analysedReport } from './report-fixture.ts'
import { ANALYSIS_SECTIONS } from './report-sections.ts'
import type { SessionReport } from './report-text.ts'

const ctx = { modeTitle: (id: string) => `T:${id}` }
const section = (id: string) => {
  const s = ANALYSIS_SECTIONS.find((x) => x.id === id)
  if (!s) throw new Error(id)
  return s
}

describe('analysis sections', () => {
  it('have unique ids', () => {
    const ids = ANALYSIS_SECTIONS.map((s) => s.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('are all empty for reports saved before the analysis existed', () => {
    const old: SessionReport = { ...analysedReport, analysis: undefined }
    for (const s of ANALYSIS_SECTIONS) {
      expect(s.isEmpty(old)).toBe(true)
      expect(s.csv(old, ctx)).toEqual([])
    }
  })

  it('are all filled for the fixture', () => {
    for (const s of ANALYSIS_SECTIONS) {
      expect(s.isEmpty(analysedReport)).toBe(false)
      expect(s.markdown(analysedReport, ctx).length).toBeGreaterThan(0)
      expect(s.csv(analysedReport, ctx).length).toBeGreaterThan(0)
    }
  })

  it('writes wrong answers with counts and shares, and escapes table pipes in labels', () => {
    const md = section('misconceptions').markdown(analysedReport, ctx).join('\n')
    expect(md).toContain('"Transport": 3 players (75 %)')
    expect(md).toContain('Which / layer?')
  })

  it('names the mode and how many were fooled', () => {
    const [line] = section('fooling').markdown(analysedReport, ctx)
    expect(line).toContain('player lie')
    expect(line).toContain('T:fake-out')
    expect(line).toContain('fooled 2 (50 %)')
  })

  it('renders the heatmap as a table with numbers, empty cells where a concept was not asked', () => {
    const md = section('heatmap').markdown(analysedReport, ctx)
    expect(md[0]).toBe('| Concept | R1 | R2 | All |')
    expect(md[2]).toBe('| Layers, OSI | 25 % (1/4) |  | 25 % |')
  })

  it('lists follow-up slides with concept names', () => {
    expect(section('followUps').markdown(analysedReport, ctx)).toEqual([
      '- Slide 7 "Layers": Layers, OSI (25 % correct)',
    ])
  })

  it('emits csv rows tagged by section', () => {
    const rows = ANALYSIS_SECTIONS.flatMap((s) => s.csv(analysedReport, ctx))
    expect(rows.map((r) => r.section)).toEqual([
      'wrong-answer',
      'fooling',
      'concept',
      'follow-up-slide',
    ])
    expect(rows[0]).toMatchObject({ round: 1, item: 'mcq-1', count: 3, share: 0.75 })
  })
})
