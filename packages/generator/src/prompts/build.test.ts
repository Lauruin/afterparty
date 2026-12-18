import { describe, expect, it } from 'vitest'
import { makeIngest, PLAN } from '../../test/fixture.ts'
import { draftMessage, instructionsBlock, planMessage, slideParts, targetsLine } from './build.ts'

const ZERO = {
  mcq: 0,
  truefalse: 0,
  oddOneOut: 0,
  ordering: 0,
  matching: 0,
  term: 0,
  bluff: 0,
  misconception: 0,
  label: 0,
  spotError: 0,
  puzzle: 0,
  opinion: 0,
}

describe('prompt builders', () => {
  it('fences presenter instructions as data', () => {
    expect(instructionsBlock(undefined)).toBe('Presenter instructions: none.')
    expect(instructionsBlock('  focus on 4-9 ')).toContain('<<<\nfocus on 4-9\n>>>')
  })

  it('plan message lists every slide with notes and the selection', () => {
    const ingest = makeIngest()
    ;(ingest.pages[1] as { notes?: string }).notes = 'Say why'
    const text = planMessage(ingest, { selection: [2] })
      .map((p) => (p.type === 'text' ? p.text : ''))
      .join()
    expect(text).toContain('=== Slide 1 ===')
    expect(text).toContain('Speaker notes (context only, not evidence): Say why')
    expect(text).toContain('only for slides 2')
    expect(text).toContain('- pop-quiz: mcq, truefalse, oddOneOut')
  })

  it('draft message carries images, block ids and targets', () => {
    const ingest = makeIngest()
    const page = ingest.pages[1]
    if (!page) throw new Error('fixture')
    const image = { type: 'image' as const, mediaType: 'image/png' as const, base64: 'AA' }
    const parts = draftMessage({
      plan: PLAN,
      slides: [2],
      slideParts: slideParts([page], new Map([[2, image]])),
      targets: { ...ZERO, mcq: 3 },
    })
    expect(parts[1]).toBe(image)
    const text = parts.map((p) => (p.type === 'text' ? p.text : '')).join('\n')
    expect(text).toContain('p2-b2: "Chainring teeth divided by cog teeth"')
    expect(text).toContain('mcq 3')
    expect(text).toContain('language "en"')
  })

  it('targets line names required and optional types', () => {
    const line = targetsLine({ ...ZERO, mcq: 2, term: 1 })
    expect(line).toContain('mcq 2, term 1')
    expect(line).toContain('Also write truefalse, oddOneOut')
  })
})
