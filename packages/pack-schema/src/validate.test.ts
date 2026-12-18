import { describe, expect, it } from 'vitest'
import { getAt, mutatedPack, readValid, setAt, VALID_DIR, writePack } from '../test/helpers.ts'
import type { Issue, ValidationResult } from './validate.ts'
import { minimumQuotas, validatePack } from './validate.ts'

const codes = (issues: Issue[]) => issues.map((i) => i.code)

function run(mutate: (f: ReturnType<typeof readValid>) => void): ValidationResult {
  return validatePack(mutatedPack(mutate))
}

/** Replaces the items file for `type` with `n` generated copies of its first item. */
function cloneItems(f: ReturnType<typeof readValid>, file: string, n: number, prefix: string) {
  const first = getAt<Record<string, unknown>>(f, file, '0')
  f.set(
    file,
    Array.from({ length: n }, (_, i) => ({
      ...first,
      id: `${prefix}-${String(i + 1).padStart(3, '0')}`,
    })),
  )
}

describe('valid fixture', () => {
  it('has no errors and covers all 12 item types', () => {
    const r = validatePack(VALID_DIR)
    expect(r.errors).toEqual([])
    expect(r.stats?.itemCount).toBe(12)
    expect(Object.values(r.stats?.perType ?? {}).every((n) => n === 1)).toBe(true)
    expect(r.stats?.slidesWithoutItems).toEqual([])
    expect(codes(r.warnings).every((c) => c === 'quota')).toBe(true)
  })
})

describe('errors', () => {
  it('1: schema violation and missing files', () => {
    const r = run((f) => setAt(f, 'items/mcq.json', '0.difficulty', 7))
    expect(codes(r.errors)).toEqual(['schema'])
    expect(r.errors[0]?.message).toContain('items/mcq.json')
    expect(r.errors[0]?.itemId).toBe('mcq-001')
    expect(codes(run((f) => f.delete('pack.json')).errors)).toContain('missing-file')
  })

  it('1: unsupported schemaVersion, bad JSON, unknown or mismatched item file', () => {
    expect(codes(run((f) => setAt(f, 'pack.json', 'schemaVersion', 2)).errors)).toContain(
      'schema-version',
    )
    expect(codes(run((f) => f.set('ingest.json', '{ nope')).errors)).toContain('invalid-json')
    expect(codes(run((f) => f.set('items/other.json', [])).errors)).toContain('unknown-item-file')
    const r = run((f) => f.set('items/tf.json', f.get('items/mcq.json')))
    expect(codes(r.errors)).toContain('unknown-item-file')
    const mismatch = run((f) => f.set('items/truefalse.json', f.get('items/mcq.json')))
    expect(codes(mismatch.errors)).toContain('file-type-mismatch')
  })

  it('2: pdfSha256 mismatch', () => {
    const r = run((f) => setAt(f, 'pack.json', 'meta.pdfSha256', 'b'.repeat(64)))
    expect(codes(r.errors)).toEqual(['sha-mismatch'])
  })

  it('3: duplicate ids and wrong prefix', () => {
    const r = run((f) => {
      const tf = getAt<unknown[]>(f, 'items/truefalse.json', '')
      tf.push({ ...(tf[0] as object) })
    })
    expect(codes(r.errors)).toEqual(['id-duplicate'])
    const prefix = run((f) => setAt(f, 'items/mcq.json', '0.id', 'tf-001'))
    expect(codes(prefix.errors)).toContain('id-format')
    expect(codes(run((f) => setAt(f, 'items/mcq.json', '0.id', 'mcq-1')).errors)).toContain(
      'schema',
    )
  })

  it('4: unknown concept and unused concept', () => {
    expect(
      codes(run((f) => setAt(f, 'items/mcq.json', '0.conceptIds', ['c-99'])).errors),
    ).toContain('unknown-concept')
    const unused = run((f) => {
      setAt(f, 'pack.json', 'concepts', [
        ...getAt<unknown[]>(f, 'pack.json', 'concepts'),
        { id: 'c-04', name: 'Unused', summary: 'x', importance: 1, slides: [2] },
      ])
    })
    expect(codes(unused.errors)).toEqual(['concept-unused'])
  })

  it('5: slides must exist (slideRefs, slide, evidence, pack.json)', () => {
    expect(codes(run((f) => setAt(f, 'items/mcq.json', '0.slideRefs', [9])).errors)).toEqual([
      'unknown-slide',
    ])
    expect(codes(run((f) => setAt(f, 'items/puzzle.json', '0.slide', 9)).errors)).toEqual([
      'unknown-slide',
    ])
    expect(codes(run((f) => setAt(f, 'items/mcq.json', '0.evidence.0.slide', 9)).errors)).toEqual([
      'unknown-slide',
    ])
    expect(codes(run((f) => setAt(f, 'pack.json', 'concepts.0.slides', [9])).errors)).toEqual([
      'unknown-slide',
    ])
    expect(codes(run((f) => setAt(f, 'pack.json', 'slides.1.index', 9)).errors)).toContain(
      'unknown-slide',
    )
  })

  it('6: block ids must exist on the referenced slide', () => {
    const hidden = run((f) =>
      setAt(f, 'items/label.json', '0.hiddenBlockIds', ['p3-b1', 'p3-b2', 'p2-b1']),
    )
    expect(codes(hidden.errors)).toEqual(['block-missing'])
    const target = run((f) => setAt(f, 'items/spotError.json', '0.targetBlockId', 'p2-b2'))
    expect(codes(target.errors)).toContain('block-missing')
    const decoy = run((f) =>
      setAt(f, 'items/spotError.json', '0.decoyBlockIds', ['p3-b1', 'p3-b2', 'p9-b9']),
    )
    expect(codes(decoy.errors)).toEqual(['block-missing'])
  })

  it('7: label blocks must not overlap and the slide needs a text layer', () => {
    const overlap = run((f) =>
      setAt(f, 'ingest.json', 'pages.2.blocks.1.bbox', [0.06, 0.11, 0.15, 0.06]),
    )
    expect(codes(overlap.errors)).toEqual(['label-overlap'])
    const touching = run((f) =>
      setAt(f, 'ingest.json', 'pages.2.blocks.1.bbox', [0.2, 0.1, 0.15, 0.06]),
    )
    expect(touching.errors).toEqual([])
    const noLayer = run((f) => setAt(f, 'ingest.json', 'pages.2.hasTextLayer', false))
    expect(codes(noLayer.errors)).toEqual(['no-text-layer'])
  })

  it('accepts the optional page notes and ocr flag (T7.2, T7.3); old packs have neither', () => {
    expect(getAt(readValid(), 'ingest.json', 'pages.0.notes')).toBeUndefined()
    const withBoth = run((f) => {
      setAt(f, 'ingest.json', 'pages.0.notes', 'Mention the chain.')
      setAt(f, 'ingest.json', 'pages.0.ocr', true)
    })
    expect(withBoth.errors).toEqual([])
    const bad = run((f) => setAt(f, 'ingest.json', 'pages.0.notes', 5))
    expect(codes(bad.errors)).toEqual(['schema'])
  })

  it('8: spotError original, altered and decoys', () => {
    expect(
      codes(
        run((f) => setAt(f, 'items/spotError.json', '0.original', 'Gear ratio is something'))
          .errors,
      ),
    ).toContain('spot-original-mismatch')
    const same = run((f) =>
      setAt(f, 'items/spotError.json', '0.altered', 'Gear ratio = front teeth / rear teeth'),
    )
    expect(codes(same.errors)).toEqual(['spot-unchanged'])
    const decoy = run((f) =>
      setAt(f, 'items/spotError.json', '0.decoyBlockIds', ['p3-b7', 'p3-b2', 'p3-b3']),
    )
    expect(codes(decoy.errors)).toEqual(['spot-decoy-is-target'])
  })

  it('9: mcq and oddOneOut options unique and index in range', () => {
    const dup = run((f) =>
      setAt(f, 'items/mcq.json', '0.options.1', '  PEDALLING gets harder,   top speed rises'),
    )
    expect(codes(dup.errors)).toEqual(['option-duplicate'])
    expect(codes(run((f) => setAt(f, 'items/mcq.json', '0.correctIndex', 4)).errors)).toEqual([
      'index-range',
    ])
    const three = run((f) => {
      setAt(f, 'items/mcq.json', '0.options', ['a', 'b', 'c'])
      setAt(f, 'items/mcq.json', '0.correctIndex', 3)
    })
    expect(codes(three.errors)).toEqual(['index-range'])
    expect(
      codes(run((f) => setAt(f, 'items/oddOneOut.json', '0.options.1', 'chainring')).errors),
    ).toEqual(['option-duplicate'])
    expect(codes(run((f) => setAt(f, 'items/oddOneOut.json', '0.oddIndex', 4)).errors)).toEqual([
      'index-range',
    ])
  })

  it('10: length limits', () => {
    const long = 'x'.repeat(121)
    expect(codes(run((f) => setAt(f, 'items/mcq.json', '0.prompt', long)).errors)).toEqual([
      'schema',
    ])
    expect(
      codes(run((f) => setAt(f, 'items/mcq.json', '0.options.0', 'y'.repeat(61))).errors),
    ).toEqual(['schema'])
    expect(
      codes(run((f) => setAt(f, 'items/mcq.json', '0.explanation', 'z'.repeat(201))).errors),
    ).toEqual(['schema'])
    expect(
      codes(run((f) => setAt(f, 'items/ordering.json', '0.steps', ['a', 'b'])).errors),
    ).toEqual(['schema'])
    expect(codes(run((f) => setAt(f, 'items/term.json', '0.taboo', ['a', 'b'])).errors)).toEqual([
      'schema',
    ])
    expect(codes(run((f) => setAt(f, 'items/puzzle.json', '0.cols', 5)).errors)).toEqual(['schema'])
    expect(
      codes(run((f) => setAt(f, 'items/bluff.json', '0.prompt', 'no blank here')).errors),
    ).toEqual(['schema'])
    expect(
      codes(run((f) => setAt(f, 'pack.json', 'concepts.0.name', 'n'.repeat(41))).errors),
    ).toEqual(['schema'])
    // Limits that depend on ingest text.
    const block = run((f) =>
      setAt(f, 'ingest.json', 'pages.2.blocks.0.text', 'A hidden label that is far too long'),
    )
    expect(codes(block.errors)).toEqual(['limit'])
    const altered = run((f) => setAt(f, 'items/spotError.json', '0.altered', 'Gear ratio = teeth'))
    expect(codes(altered.errors)).toEqual(['limit'])
  })

  it('11: evidence needs a quote or a visual', () => {
    const r = run((f) => setAt(f, 'items/mcq.json', '0.evidence', [{ slide: 2 }]))
    expect(codes(r.errors)).toEqual(['evidence-empty'])
  })
})

describe('warnings', () => {
  it('1: quote not found verbatim (whitespace and case are ignored)', () => {
    const ok = run((f) =>
      setAt(
        f,
        'items/mcq.json',
        '0.evidence.0.quote',
        'a SMALLER  rear\nsprocket gives a higher gear ratio',
      ),
    )
    expect(codes(ok.warnings)).not.toContain('quote-not-found')
    const bad = run((f) =>
      setAt(f, 'items/mcq.json', '0.evidence.0.quote', 'A smaller sprocket means a higher ratio'),
    )
    expect(codes(bad.warnings)).toContain('quote-not-found')
    expect(bad.errors).toEqual([])
  })

  it('2: mcq correct-answer position imbalance (>40%, >= 8 items)', () => {
    const skew = run((f) => cloneItems(f, 'items/mcq.json', 8, 'mcq'))
    expect(codes(skew.warnings)).toContain('mcq-position-imbalance')
    const few = run((f) => cloneItems(f, 'items/mcq.json', 7, 'mcq'))
    expect(codes(few.warnings)).not.toContain('mcq-position-imbalance')
    const balanced = run((f) => {
      cloneItems(f, 'items/mcq.json', 8, 'mcq')
      for (let i = 0; i < 8; i++) {
        const opts = getAt<string[]>(f, 'items/mcq.json', `${i}.options`)
        const idx = i % 4
        const [correct] = opts.splice(0, 1)
        opts.splice(idx, 0, correct as string)
        setAt(f, 'items/mcq.json', `${i}.correctIndex`, idx)
      }
    })
    expect(codes(balanced.warnings)).not.toContain('mcq-position-imbalance')
  })

  it('3: truefalse balance outside 35 to 65% true', () => {
    const r = run((f) => cloneItems(f, 'items/truefalse.json', 6, 'tf'))
    expect(codes(r.warnings)).toContain('tf-imbalance')
    const ok = run((f) => {
      cloneItems(f, 'items/truefalse.json', 6, 'tf')
      for (const i of [0, 1, 2]) setAt(f, 'items/truefalse.json', `${i}.isTrue`, false)
    })
    expect(codes(ok.warnings)).not.toContain('tf-imbalance')
  })

  it('4: more than 60% of mcq + truefalse are remember', () => {
    const r = run((f) => {
      cloneItems(f, 'items/truefalse.json', 5, 'tf')
      for (let i = 0; i < 5; i++) setAt(f, 'items/truefalse.json', `${i}.bloom`, 'remember')
    })
    expect(codes(r.warnings)).toContain('bloom-remember-heavy')
    expect(codes(validatePack(VALID_DIR).warnings)).not.toContain('bloom-remember-heavy')
  })

  it('5: difficulty distribution', () => {
    const none3 = run((f) => {
      for (const t of ['label', 'spotError', 'misconception', 'opinion'])
        setAt(f, `items/${t}.json`, '0.difficulty', 2)
    })
    expect(none3.warnings.filter((w) => w.code === 'difficulty-too-easy')).toHaveLength(1)
    const easy = run((f) => {
      for (const t of ['mcq', 'truefalse', 'oddOneOut', 'ordering', 'matching', 'term', 'bluff']) {
        setAt(f, `items/${t}.json`, '0.difficulty', 1)
      }
    })
    expect(easy.warnings.some((w) => w.message.includes('difficulty 1'))).toBe(true)
  })

  it('6: fewer items than the minimum quotas', () => {
    const r = validatePack(VALID_DIR)
    const quota = r.warnings.filter((w) => w.code === 'quota')
    expect(quota.map((w) => w.message.split(' ')[2])).toEqual(
      expect.arrayContaining(['mcq', 'truefalse', 'term', 'bluff', 'misconception']),
    )
    const full = run((f) => {
      cloneItems(f, 'items/mcq.json', 12, 'mcq')
      cloneItems(f, 'items/truefalse.json', 6, 'tf')
      cloneItems(f, 'items/term.json', 8, 'term')
      cloneItems(f, 'items/bluff.json', 8, 'bluff')
      cloneItems(f, 'items/misconception.json', 4, 'mis')
    })
    expect(codes(full.warnings)).not.toContain('quota')
  })

  it('6: quota minimums scale with concepts', () => {
    const pack = JSON.parse(JSON.stringify(readValid().get('pack.json')))
    expect(minimumQuotas(pack).mcq).toBe(12)
    expect(minimumQuotas(pack).misconception).toBe(4)
  })

  it('7: mcq option lengths differ strongly', () => {
    const r = run((f) =>
      setAt(f, 'items/mcq.json', '0.options', [
        'Faster',
        'Slower',
        'Same',
        'It becomes much faster but needs more force',
      ]),
    )
    expect(codes(r.warnings)).toContain('mcq-length-skew')
    expect(codes(validatePack(VALID_DIR).warnings)).not.toContain('mcq-length-skew')
  })

  it('8: term appears in its own taboo list or hint', () => {
    const taboo = run((f) =>
      setAt(f, 'items/term.json', '0.taboo', ['gear', 'derailleur ', 'chain']),
    )
    expect(codes(taboo.warnings)).toContain('term-in-taboo')
    const hint = run((f) => setAt(f, 'items/term.json', '0.hint', 'The Derailleur shifts'))
    expect(codes(hint.warnings)).toContain('term-in-hint')
    expect(codes(validatePack(VALID_DIR).warnings)).not.toContain('term-in-hint')
  })

  it('9: duplicate prompts (similarity > 0.85)', () => {
    const r = run((f) => {
      const tf = getAt<unknown[]>(f, 'items/truefalse.json', '')
      tf.push({ ...(tf[0] as object), id: 'tf-002', statement: 'Pedalling turns the chainring!' })
    })
    expect(codes(r.warnings)).toContain('duplicate-prompt')
    const distinct = run((f) => {
      const tf = getAt<unknown[]>(f, 'items/truefalse.json', '')
      tf.push({ ...(tf[0] as object), id: 'tf-002', statement: 'The saddle is the heaviest part.' })
    })
    expect(codes(distinct.warnings)).not.toContain('duplicate-prompt')
  })
})

describe('stats', () => {
  it('counts types, difficulty, bloom, positions and uncovered slides', () => {
    const r = run((f) => {
      setAt(f, 'items/puzzle.json', '0.slide', 3)
      setAt(f, 'items/puzzle.json', '0.slideRefs', [3])
      setAt(f, 'items/puzzle.json', '0.evidence', [{ slide: 3, visual: 'x' }])
    })
    expect(r.stats?.slidesWithoutItems).toEqual([4])
    const v = validatePack(VALID_DIR).stats
    expect(v?.difficulty).toEqual({ 1: 0, 2: 8, 3: 4 })
    expect(v?.bloom.understand).toBe(12)
    expect(v?.mcqCorrectPosition).toEqual([1, 0, 0, 0])
    expect(v?.concepts.map((c) => c.items)).toEqual([6, 5, 1])
  })

  it('writePack round-trips a pristine copy', () => {
    expect(validatePack(writePack(readValid())).errors).toEqual([])
  })
})
