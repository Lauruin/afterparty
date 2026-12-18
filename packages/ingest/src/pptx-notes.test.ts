import { strToU8, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { decodeXml, extractPptxNotes, notesText } from './pptx-notes.ts'

const rel = (id: string, target: string) => `<Relationship Id="${id}" Type="x" Target="${target}"/>`
const rels = (...r: string[]) => `<?xml version="1.0"?><Relationships>${r.join('')}</Relationships>`
const para = (...runs: string[]) =>
  `<a:p>${runs.map((t) => `<a:r><a:t>${t}</a:t></a:r>`).join('')}</a:p>`
const notesXml = (...paras: string[]) =>
  `<p:notes><p:cSld><p:spTree>` +
  `<p:sp><p:nvSpPr><p:nvPr><p:ph type="sldImg"/></p:nvPr></p:nvSpPr></p:sp>` +
  `<p:sp><p:nvSpPr><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:txBody>${paras.join('')}</p:txBody></p:sp>` +
  `<p:sp><p:nvSpPr><p:nvPr><p:ph type="sldNum"/></p:nvPr></p:nvSpPr><p:txBody>${para('7')}</p:txBody></p:sp>` +
  `</p:spTree></p:cSld></p:notes>`

interface Slide {
  rId: string
  file: string
  notes?: string
  hidden?: boolean
}

/** A minimal PPTX: slides in `order`, each with an optional notes slide. */
function buildPptx(slides: Slide[]): Uint8Array {
  const files: Record<string, Uint8Array> = {
    'ppt/presentation.xml': strToU8(
      `<p:presentation xmlns:r="r"><p:sldIdLst>${slides
        .map((s, i) => `<p:sldId id="${256 + i}" r:id="${s.rId}"/>`)
        .join('')}</p:sldIdLst></p:presentation>`,
    ),
    'ppt/_rels/presentation.xml.rels': strToU8(
      rels(...slides.map((s) => rel(s.rId, `slides/${s.file}.xml`))),
    ),
  }
  for (const s of slides) {
    files[`ppt/slides/${s.file}.xml`] = strToU8(
      `<p:sld ${s.hidden ? 'show="0" ' : ''}xmlns:p="p"><p:cSld/></p:sld>`,
    )
    if (s.notes !== undefined) {
      files[`ppt/slides/_rels/${s.file}.xml.rels`] = strToU8(
        rels(
          rel('rId1', '../slideLayouts/slideLayout1.xml'),
          rel('rId2', `../notesSlides/n-${s.file}.xml`),
        ),
      )
      files[`ppt/notesSlides/n-${s.file}.xml`] = strToU8(s.notes)
    }
  }
  return zipSync(files)
}

describe('decodeXml', () => {
  it('decodes named and numeric entities', () => {
    expect(decodeXml('a &amp; b &lt;c&gt; &quot;d&quot; &apos;e&apos; &#65;&#x42;')).toBe(
      'a & b <c> "d" \'e\' AB',
    )
  })
  it('replaces out-of-range or surrogate code points instead of throwing', () => {
    expect(decodeXml('x&#99999999;y&#x110000;&#xD800;&#0;&#x1F600;')).toBe(
      'x\uFFFDy\uFFFD\uFFFD\uFFFD😀',
    )
  })
})

describe('notesText', () => {
  it('takes only the body placeholder, one line per paragraph, runs joined', () => {
    const xml = notesXml(para('Say hello ', 'first'), para('Second &amp; last'), para('  '))
    expect(notesText(xml)).toBe('Say hello first\nSecond & last')
  })

  it('treats a line break as a space and collapses whitespace', () => {
    const xml = notesXml(
      '<a:p><a:r><a:t>one</a:t></a:r><a:br/><a:r><a:t>two   three</a:t></a:r></a:p>',
    )
    expect(notesText(xml)).toBe('one two three')
  })

  it('is empty without a body placeholder', () => {
    expect(notesText('<p:notes/>')).toBe('')
  })
})

describe('extractPptxNotes', () => {
  it('maps notes to slide numbers by presentation order, not by file name', () => {
    const pptx = buildPptx([
      { rId: 'rId5', file: 'slide9', notes: notesXml(para('nine is first')) },
      { rId: 'rId6', file: 'slide2' },
      { rId: 'rId7', file: 'slide1', notes: notesXml(para('third slide')) },
    ])
    expect([...extractPptxNotes(pptx)]).toEqual([
      [1, 'nine is first'],
      [3, 'third slide'],
    ])
  })

  it('skips slides whose notes are empty', () => {
    const pptx = buildPptx([{ rId: 'rId1', file: 'slide1', notes: notesXml(para(' ')) }])
    expect(extractPptxNotes(pptx).size).toBe(0)
  })

  it('does not count hidden slides (LibreOffice leaves them out of the PDF)', () => {
    const pptx = buildPptx([
      { rId: 'rId1', file: 'slide1', hidden: true, notes: notesXml(para('hidden')) },
      { rId: 'rId2', file: 'slide2', notes: notesXml(para('visible')) },
    ])
    expect([...extractPptxNotes(pptx)]).toEqual([[1, 'visible']])
  })

  it('rejects a zip that is not a presentation', () => {
    expect(() => extractPptxNotes(zipSync({ 'readme.txt': strToU8('x') }))).toThrow(/Not a PPTX/)
  })
})
