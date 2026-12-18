import { describe, expect, it } from 'vitest'
import { csvField, reportCsv, reportFileName, reportJson } from './report-export.ts'
import { analysedReport } from './report-fixture.ts'

const ctx = { modeTitle: (id: string) => id }

describe('csvField', () => {
  it('quotes commas, quotes and newlines', () => {
    expect(csvField('a,b')).toBe('"a,b"')
    expect(csvField('say "hi"')).toBe('"say ""hi"""')
    expect(csvField('a\nb')).toBe('"a\nb"')
    expect(csvField('plain')).toBe('plain')
    expect(csvField(0.5)).toBe('0.5')
  })
  it('defuses spreadsheet formulas in text but not negative numbers', () => {
    expect(csvField('=SUM(A1)')).toBe("'=SUM(A1)")
    expect(csvField('@x')).toBe("'@x")
    expect(csvField(-1)).toBe('-1')
  })
})

describe('reportCsv', () => {
  const lines = reportCsv(analysedReport, ctx).trimEnd().split('\r\n')
  it('has a header, the item rows and every section', () => {
    expect(lines[0]).toBe('section,round,item,concept,label,detail,count,share')
    expect(lines.map((l) => l.split(',')[0])).toEqual([
      'section',
      'item',
      'wrong-answer',
      'fooling',
      'concept',
      'follow-up-slide',
    ])
  })
  it('keeps lies that look like formulas inert', () => {
    expect(lines.find((l) => l.startsWith('fooling'))).toContain('player lie: =SUM(A1)')
  })
  it('works without analysis', () => {
    const out = reportCsv({ ...analysedReport, analysis: undefined }, ctx)
      .trimEnd()
      .split('\r\n')
    expect(out).toHaveLength(2)
  })
})

describe('reportJson / reportFileName', () => {
  it('round-trips the report', () => {
    expect(JSON.parse(reportJson(analysedReport))).toEqual(
      JSON.parse(JSON.stringify(analysedReport)),
    )
  })
  it('names files by code and date', () => {
    expect(reportFileName(analysedReport, 'csv')).toBe('afterparty-ABCD-2026-12-16.csv')
  })
})
