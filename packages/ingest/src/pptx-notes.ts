// Speaker notes from a PPTX (a zip of XML parts): slide order from ppt/presentation.xml, slide to
// notes mapping through the slide's .rels, text from the notes slide's body placeholder.

import { posix } from 'node:path'
import { strFromU8, unzipSync } from 'fflate'
import { UserError } from './user-error.ts'

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }

/** A character reference as text; U+FFFD for code points XML does not allow (malformed decks). */
function codePoint(n: number): string {
  const valid = n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff)
  return String.fromCodePoint(valid ? n : 0xfffd)
}

export function decodeXml(s: string): string {
  return s.replace(/&(?:#(\d+)|#x([0-9a-fA-F]+)|(amp|lt|gt|quot|apos));/g, (_, dec, hex, name) =>
    name ? (ENTITIES[name] as string) : codePoint(Number.parseInt(dec ?? hex, dec ? 10 : 16)),
  )
}

/** Attribute value of the first `name="..."` in a tag string. */
function attr(tag: string, name: string): string | null {
  const m = new RegExp(`(?:^|[\\s:])${name}="([^"]*)"`).exec(tag)
  return m ? decodeXml(m[1] as string) : null
}

function tags(xml: string, name: string): string[] {
  return xml.match(new RegExp(`<${name}\\b[^>]*>`, 'g')) ?? []
}

/** Relationship id -> target, resolved against the part that owns the .rels file. */
function readRels(xml: string, baseDir: string): Map<string, string> {
  const map = new Map<string, string>()
  for (const t of tags(xml, 'Relationship')) {
    const id = attr(t, 'Id')
    const target = attr(t, 'Target')
    if (id && target) {
      map.set(
        id,
        target.startsWith('/') ? target.slice(1) : posix.normalize(posix.join(baseDir, target)),
      )
    }
  }
  return map
}

/** Text of the body placeholder of a notesSlide XML: paragraphs joined by "\n", runs by nothing. */
export function notesText(xml: string): string {
  const shapes = xml.match(/<p:sp\b[\s\S]*?<\/p:sp>/g) ?? []
  const body = shapes.filter((sp) => /<p:ph\b[^>]*\btype="body"/.test(sp))
  const paragraphs = body.flatMap((sp) => sp.match(/<a:p\b[\s\S]*?<\/a:p>/g) ?? [])
  return paragraphs
    .map((p) => {
      const parts = p.match(/<a:t\b[^>]*>[\s\S]*?<\/a:t>|<a:br\b[^>]*\/>/g) ?? []
      const text = parts
        .map((r) => (r.startsWith('<a:br') ? ' ' : decodeXml(r.replace(/<[^>]+>/g, ''))))
        .join('')
      return text.replace(/\s+/g, ' ').trim()
    })
    .filter((p) => p !== '')
    .join('\n')
}

/**
 * Speaker notes by 1-based slide number as LibreOffice exports it: hidden slides are not in the PDF,
 * so they do not count. Slides without notes are absent from the map.
 */
export function extractPptxNotes(bytes: Uint8Array): Map<number, string> {
  const files = unzipSync(bytes, {
    filter: (f) =>
      /^ppt\/(presentation\.xml|_rels\/presentation\.xml\.rels|slides\/(_rels\/)?[^/]+\.xml(\.rels)?|notesSlides\/[^/]+\.xml)$/.test(
        f.name,
      ),
  })
  const read = (name: string): string | null => {
    const f = files[name]
    return f ? strFromU8(f) : null
  }
  const presentation = read('ppt/presentation.xml')
  const presRels = read('ppt/_rels/presentation.xml.rels')
  if (!presentation || !presRels) throw new UserError('Not a PPTX: ppt/presentation.xml is missing')
  const slideTargets = readRels(presRels, 'ppt')

  const notes = new Map<number, string>()
  let n = 0
  for (const t of tags(presentation, 'p:sldId')) {
    const slidePath = slideTargets.get(attr(t, 'r:id') ?? '')
    if (!slidePath) continue
    const slideXml = read(slidePath)
    if (slideXml !== null && /<p:sld\b[^>]*\sshow="(0|false)"/.test(slideXml)) continue
    n++
    const rels = read(`${posix.dirname(slidePath)}/_rels/${posix.basename(slidePath)}.rels`)
    if (!rels) continue
    const notesPath = [...readRels(rels, posix.dirname(slidePath)).values()].find((p) =>
      p.startsWith('ppt/notesSlides/'),
    )
    const xml = notesPath ? read(notesPath) : null
    const text = xml ? notesText(xml) : ''
    if (text !== '') notes.set(n, text)
  }
  return notes
}
