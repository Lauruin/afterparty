// Builds test/fixtures/fixture.pdf (4 pages, 960x540 pt). Run: pnpm tsx packages/ingest/test/make-fixture.ts
import { writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PDFDocument, rgb, StandardFonts } from 'pdf-lib'

export const PAGE_W = 960
export const PAGE_H = 540
/** Diagram labels on page 2: text, baseline-left x and baseline y (PDF coordinates, y up), size. */
export const DIAGRAM_LABELS = [
  { text: 'Chainring', x: 150, y: 380, size: 16 },
  { text: 'Chain', x: 650, y: 380, size: 16 },
  { text: 'Rear cog', x: 150, y: 150, size: 16 },
  { text: 'Derailleur', x: 650, y: 150, size: 16 },
]

export async function buildFixture(): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  doc.setTitle('Fixture deck')
  doc.setCreationDate(new Date('2026-01-01T00:00:00Z'))
  doc.setModificationDate(new Date('2026-01-01T00:00:00Z'))
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)
  const font = await doc.embedFont(StandardFonts.Helvetica)
  const dark = rgb(0.1, 0.15, 0.3)
  const bar = (page: ReturnType<typeof doc.addPage>) =>
    page.drawRectangle({
      x: 0,
      y: PAGE_H - 24,
      width: PAGE_W,
      height: 24,
      color: rgb(0.1, 0.45, 0.8),
    })

  // 1: title page
  const p1 = doc.addPage([PAGE_W, PAGE_H])
  bar(p1)
  p1.drawText('How Bicycle Gears Work', { x: 80, y: 300, size: 48, font: bold, color: dark })
  p1.drawText('An introduction for beginners', { x: 80, y: 250, size: 22, font, color: dark })

  // 2: fake diagram, rectangles + 4 short separated labels
  const p2 = doc.addPage([PAGE_W, PAGE_H])
  bar(p2)
  p2.drawText('Parts of a drivetrain', { x: 60, y: 470, size: 34, font: bold, color: dark })
  p2.drawRectangle({ x: 130, y: 250, width: 160, height: 100, color: rgb(0.8, 0.85, 0.9) })
  p2.drawRectangle({ x: 630, y: 250, width: 160, height: 100, color: rgb(0.9, 0.8, 0.7) })
  p2.drawRectangle({ x: 130, y: 180, width: 160, height: 40, color: rgb(0.7, 0.9, 0.7) })
  p2.drawRectangle({ x: 630, y: 180, width: 160, height: 40, color: rgb(0.9, 0.7, 0.8) })
  for (const l of DIAGRAM_LABELS) {
    p2.drawText(l.text, { x: l.x, y: l.y, size: l.size, font, color: rgb(0, 0, 0) })
  }

  // 3 and 4: page 3 is a build step (text prefix) of page 4
  const bullets = [
    'Pedalling turns the front chainring.',
    'The chain moves the rear cog.',
    'A smaller cog gives a higher gear.',
  ]
  for (const count of [2, 3]) {
    const p = doc.addPage([PAGE_W, PAGE_H])
    bar(p)
    p.drawText('The gear ratio', { x: 60, y: 470, size: 34, font: bold, color: dark })
    bullets.slice(0, count).forEach((b, i) => {
      p.drawText(b, { x: 80, y: 390 - i * 44, size: 22, font, color: rgb(0, 0, 0) })
    })
  }

  return doc.save()
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const out = join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'fixture.pdf')
  await writeFile(out, await buildFixture())
  console.log(`Wrote ${out}`)
}
