// Builds deck.pdf for the "How bicycle gears work" example deck (pdf-lib, vector only).
// Run: pnpm example:build
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PDFDocument, type PDFFont, type PDFPage, rgb, StandardFonts } from 'pdf-lib'

async function main() {
  const W = 960
  const H = 540
  const MX = 60 // horizontal margin
  const ACCENT = rgb(0.12, 0.4, 0.78)
  const INK = rgb(0.13, 0.13, 0.15)
  const GREY = rgb(0.45, 0.47, 0.5)
  const LIGHT = rgb(0.92, 0.95, 0.99)
  const WHITE = rgb(1, 1, 1)

  const WHEEL_M = 2.1 // wheel circumference in metres
  const CADENCE = 80 // rpm used in the chart

  const doc = await PDFDocument.create()
  doc.setTitle('How bicycle gears work')
  doc.setAuthor('Afterparty example content')
  doc.setLanguage('en')
  const reg = await doc.embedFont(StandardFonts.Helvetica)
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)

  let pageNo = 0
  const TOTAL = 14

  // All coordinates below are top-based (y grows downwards); text y is the baseline.
  const Y = (y: number) => H - y

  function text(
    p: PDFPage,
    s: string,
    x: number,
    y: number,
    size: number,
    f: PDFFont = reg,
    color = INK,
  ) {
    p.drawText(s, { x, y: Y(y), size, font: f, color })
  }

  function wrap(s: string, f: PDFFont, size: number, maxW: number): string[] {
    const lines: string[] = []
    let cur = ''
    for (const word of s.split(' ')) {
      const next = cur ? `${cur} ${word}` : word
      if (f.widthOfTextAtSize(next, size) <= maxW) cur = next
      else {
        if (cur) lines.push(cur)
        cur = word
      }
    }
    if (cur) lines.push(cur)
    return lines
  }

  /** Draws wrapped text, returns the baseline y after the last line. */
  function para(
    p: PDFPage,
    s: string,
    x: number,
    y: number,
    size: number,
    maxW: number,
    f: PDFFont = reg,
    color = INK,
    lead = 1.3,
  ) {
    let yy = y
    for (const line of wrap(s, f, size, maxW)) {
      text(p, line, x, yy, size, f, color)
      yy += size * lead
    }
    return yy
  }

  function centered(
    p: PDFPage,
    s: string,
    cx: number,
    y: number,
    size: number,
    f: PDFFont = reg,
    color = INK,
  ) {
    text(p, s, cx - f.widthOfTextAtSize(s, size) / 2, y, size, f, color)
  }

  function newSlide(title?: string): PDFPage {
    const p = doc.addPage([W, H])
    pageNo++
    p.drawRectangle({ x: 0, y: 0, width: W, height: H, color: WHITE })
    if (title) {
      p.drawRectangle({ x: 0, y: Y(18), width: W, height: 18, color: ACCENT })
      para(p, title, MX, 85, 36, W - 2 * MX, bold, INK, 1.1)
      p.drawLine({
        start: { x: MX, y: Y(105) },
        end: { x: MX + 80, y: Y(105) },
        thickness: 4,
        color: ACCENT,
      })
      text(p, `${pageNo} / ${TOTAL}`, W - MX - 50, H - 22, 14, reg, GREY)
    }
    return p
  }

  function bullets(
    p: PDFPage,
    items: string[],
    x: number,
    y: number,
    size = 24,
    maxW = W - 2 * MX - 20,
    gap = 16,
  ) {
    let yy = y
    for (const it of items) {
      p.drawCircle({ x: x + 5, y: Y(yy - size * 0.32), size: 5, color: ACCENT })
      yy = para(p, it, x + 24, yy, size, maxW - 24) + gap
    }
    return yy
  }

  // ---- Facts -------------------------------------------------------------
  const ratio = (c: number, r: number) => c / r
  const tableRows = [
    { chain: 34, cog: 34, note: 'Easiest, for steep hills' },
    { chain: 34, cog: 17, note: 'Easy cruising' },
    { chain: 50, cog: 20, note: 'Flat road' },
    { chain: 50, cog: 11, note: 'Hardest, for descents' },
  ]
  const speedKmh = (ratioValue: number) => (CADENCE * ratioValue * WHEEL_M * 60) / 1000
  const chartGears = [
    { label: '34 / 34', sub: 'ratio 1.00', c: 34, r: 34 },
    { label: '50 / 20', sub: 'ratio 2.50', c: 50, r: 20 },
    { label: '48 / 12', sub: 'ratio 4.00', c: 48, r: 12 },
  ]

  // 1 Title
  {
    const p = newSlide()
    p.drawRectangle({ x: 0, y: 0, width: 24, height: H, color: ACCENT })
    text(p, 'How bicycle gears work', 80, 240, 54, bold)
    p.drawLine({
      start: { x: 80, y: Y(270) },
      end: { x: 240, y: Y(270) },
      thickness: 5,
      color: ACCENT,
    })
    text(p, 'A 10-minute introduction to the drivetrain', 80, 315, 26, reg, GREY)
    text(p, 'Example deck, CC0', 80, 480, 16, reg, GREY)
  }

  // 2 Agenda
  {
    const p = newSlide('Agenda')
    bullets(
      p,
      [
        'Why bicycles have gears',
        'The parts of the drivetrain',
        'Key terms: cadence, gear ratio, cog, derailleur',
        'What happens when you shift',
        'Gear ratios and speed',
        'Choosing a gear and avoiding cross-chaining',
      ],
      MX,
      170,
    )
  }

  // 3 Why gears
  {
    const p = newSlide('Why do bicycles have gears?')
    bullets(
      p,
      [
        'Your legs work best at a steady pedalling speed.',
        'Gears let you keep that speed on hills, flat roads and descents.',
        'A low gear is easy to pedal and gives little speed.',
        'A high gear is harder to pedal and gives more speed per pedal turn.',
      ],
      MX,
      170,
    )
  }

  // 4 Diagram
  {
    const p = newSlide('The drivetrain')
    const line = { thickness: 1.5, color: GREY }
    const ring = (cx: number, cy: number, r: number, t = 3, c = ACCENT) =>
      p.drawCircle({ x: cx, y: Y(cy), size: r, borderColor: c, borderWidth: t, color: undefined })
    const seg = (x1: number, y1: number, x2: number, y2: number, t: number, c = INK) =>
      p.drawLine({ start: { x: x1, y: Y(y1) }, end: { x: x2, y: Y(y2) }, thickness: t, color: c })
    // chainrings (front) and cassette cogs (rear)
    ring(300, 300, 70, 4)
    ring(300, 300, 50, 3)
    ring(700, 300, 30, 4)
    ring(700, 300, 22, 3)
    ring(700, 300, 15, 3)
    ring(700, 300, 6, 2, INK)
    ring(300, 300, 6, 2, INK)
    // chain (top and bottom run)
    seg(300, 230, 700, 270, 4)
    seg(300, 370, 700, 330, 4)
    // crank arm and pedal
    seg(300, 300, 262, 355, 7, GREY)
    p.drawRectangle({ x: 247, y: Y(367), width: 32, height: 10, color: INK })
    // front derailleur cage around the chain
    p.drawRectangle({
      x: 336,
      y: Y(248),
      width: 16,
      height: 32,
      borderColor: INK,
      borderWidth: 2.5,
      color: LIGHT,
    })
    // rear derailleur: arm and two jockey wheels
    seg(700, 300, 700, 352, 5, INK)
    seg(700, 352, 692, 388, 5, INK)
    p.drawCircle({ x: 700, y: Y(352), size: 8, color: WHITE, borderColor: INK, borderWidth: 2.5 })
    p.drawCircle({ x: 692, y: Y(388), size: 8, color: WHITE, borderColor: INK, borderWidth: 2.5 })
    // labels with leader lines
    const lab = (s: string, x: number, y: number) => text(p, s, x, y, 18, bold, ACCENT)
    const lead = (x1: number, y1: number, x2: number, y2: number) =>
      p.drawLine({ start: { x: x1, y: Y(y1) }, end: { x: x2, y: Y(y2) }, ...line })
    lab('Chainring', 100, 215)
    lead(205, 220, 251, 251)
    lab('Front derailleur', 270, 170)
    lead(344, 178, 344, 215)
    lab('Chain', 500, 215)
    lead(520, 222, 520, 249)
    lab('Cassette', 770, 235)
    lead(768, 230, 721, 279)
    lab('Rear derailleur', 770, 430)
    lead(766, 425, 712, 392)
    lab('Crank', 110, 415)
    lead(170, 410, 262, 362)
    text(p, 'Side view, drive side, simplified', MX, 495, 14, reg, GREY)
  }

  // 5 Terms 1
  function termsSlide(title: string, terms: Array<[string, string]>) {
    const p = newSlide(title)
    let y = 160
    for (const [term, def] of terms) {
      p.drawRectangle({ x: MX, y: Y(y + 78), width: W - 2 * MX, height: 90, color: LIGHT })
      p.drawRectangle({ x: MX, y: Y(y + 78), width: 6, height: 90, color: ACCENT })
      text(p, term, MX + 24, y + 12, 24, bold, ACCENT)
      para(p, def, MX + 24, y + 42, 20, W - 2 * MX - 48)
      y += 110
    }
  }
  termsSlide('Key terms (1)', [
    ['Cadence', 'How fast you pedal, in crank revolutions per minute (rpm).'],
    [
      'Gear ratio',
      'Chainring teeth divided by cog teeth. It tells how far the wheel turns per pedal turn.',
    ],
    [
      'Sprocket / cog',
      'A toothed wheel that the chain runs on. The rear cogs together form the cassette.',
    ],
  ])
  // 6 Terms 2
  termsSlide('Key terms (2)', [
    ['Derailleur', 'The mechanism that moves the chain from one cog or chainring to the next.'],
    [
      'Cross-chaining',
      'Running the chain at a steep sideways angle, such as big chainring with the biggest cog.',
    ],
    [
      'Chainring',
      'A toothed wheel on the crank at the front. Most road and mountain bikes have one to three.',
    ],
  ])

  // 7 Process
  {
    const p = newSlide('Shifting to a bigger rear cog')
    const steps = [
      'You press the shifter, which changes the cable tension.',
      'The rear derailleur moves sideways under the next bigger cog.',
      'The chain is pushed against the side of the bigger cog.',
      'Teeth and ramps on the cog lift the chain onto it while you keep pedalling.',
      'The ratio is now lower: pedalling is easier, speed per turn is lower.',
    ]
    let y = 150
    steps.forEach((s, i) => {
      p.drawCircle({ x: MX + 20, y: Y(y + 18), size: 20, color: ACCENT })
      centered(p, String(i + 1), MX + 20, y + 25, 22, bold, WHITE)
      para(p, s, MX + 60, y + 25, 21, W - 2 * MX - 70)
      y += 66
    })
  }

  // 8 Table
  {
    const p = newSlide('Gear ratio: chainring teeth / cog teeth')
    const cols = [
      { h: 'Chainring', w: 130 },
      { h: 'Cog', w: 100 },
      { h: 'Ratio', w: 110 },
      { h: 'Metres per pedal turn', w: 210 },
      { h: 'Typical use', w: 290 },
    ]
    const tw = cols.reduce((a, c) => a + c.w, 0)
    const x0 = (W - tw) / 2
    const rowH = 52
    let y = 150
    p.drawRectangle({ x: x0, y: Y(y + rowH), width: tw, height: rowH, color: ACCENT })
    let x = x0
    for (const c of cols) {
      text(p, c.h, x + 12, y + 33, 18, bold, WHITE)
      x += c.w
    }
    tableRows.forEach((r, i) => {
      y += rowH
      if (i % 2 === 0)
        p.drawRectangle({ x: x0, y: Y(y + rowH), width: tw, height: rowH, color: LIGHT })
      const ra = ratio(r.chain, r.cog)
      const vals = [
        `${r.chain} teeth`,
        `${r.cog} teeth`,
        ra.toFixed(2),
        (ra * WHEEL_M).toFixed(2),
        r.note,
      ]
      let cx = x0
      vals.forEach((v, j) => {
        text(p, v, cx + 12, y + 33, 18, j === 2 ? bold : reg)
        cx += cols[j]?.w ?? 0
      })
    })
    para(
      p,
      'Wheel circumference 2.1 m. Example: 50 / 20 = 2.50, so one pedal turn rolls 2.50 x 2.1 = 5.25 m.',
      x0,
      y + rowH + 40,
      18,
      tw,
      reg,
      GREY,
    )
  }

  // 9 Chart
  {
    const p = newSlide('Speed at 80 rpm in three gears')
    const ox = 150 // axis origin x
    const oy = 450 // axis origin y (top-based)
    const chartH = 280
    const maxV = 50
    const sc = chartH / maxV
    text(p, 'Speed (km/h)', MX, 150, 16, bold, GREY)
    for (let v = 0; v <= maxV; v += 10) {
      const yy = oy - v * sc
      p.drawLine({
        start: { x: ox, y: Y(yy) },
        end: { x: 860, y: Y(yy) },
        thickness: 0.5,
        color: rgb(0.85, 0.86, 0.88),
      })
      text(p, String(v), ox - 12 - reg.widthOfTextAtSize(String(v), 14), yy + 5, 14, reg, GREY)
    }
    p.drawLine({
      start: { x: ox, y: Y(oy) },
      end: { x: ox, y: Y(oy - chartH) },
      thickness: 2,
      color: INK,
    })
    p.drawLine({ start: { x: ox, y: Y(oy) }, end: { x: 860, y: Y(oy) }, thickness: 2, color: INK })
    const bw = 120
    chartGears.forEach((g, i) => {
      const v = speedKmh(ratio(g.c, g.r))
      const cx = ox + 120 + i * 230
      p.drawRectangle({ x: cx - bw / 2, y: Y(oy), width: bw, height: v * sc, color: ACCENT })
      centered(p, v.toFixed(1), cx, oy - v * sc - 8, 18, bold)
      centered(p, g.label, cx, oy + 22, 16, bold)
      centered(p, g.sub, cx, oy + 40, 14, reg, GREY)
    })
    text(p, 'Chainring / cog teeth', 560, 515, 14, reg, GREY)
    text(p, 'Speed = cadence x ratio x 2.1 m x 60 / 1000', MX, 515, 14, reg, GREY)
  }

  // 10 + 11 Build steps (same slide twice)
  function buildSlide(count: number) {
    const p = newSlide('Picking a gear on a hill')
    bullets(
      p,
      [
        'Shift down to an easier gear before the hill starts.',
        'Aim for a cadence of about 70 to 90 rpm.',
        'Ease off the pedals for a moment while the chain moves.',
        'Prefer the middle of the cassette to the extreme cogs.',
      ].slice(0, count),
      MX,
      170,
    )
  }
  buildSlide(2)
  buildSlide(4)

  // 12 Trade-off
  {
    const p = newSlide('Recommendation: avoid cross-chaining')
    p.drawRectangle({ x: MX, y: Y(182), width: W - 2 * MX, height: 56, color: LIGHT })
    text(
      p,
      'Use the small chainring with the bigger cogs, and the big chainring with the smaller cogs.',
      MX + 16,
      160,
      18,
      bold,
      ACCENT,
    )
    text(p, 'Why?', MX, 228, 24, bold)
    bullets(
      p,
      [
        'The chain runs at a sideways angle, which causes extra wear.',
        'It is noisier and can rub on the front derailleur.',
        'The chain may drop off when you shift under load.',
        'Trade-off: you give up a few overlapping gears, but you lose no useful range.',
      ],
      MX,
      270,
      20,
      W - 2 * MX - 20,
      12,
    )
  }

  // 13 Summary
  {
    const p = newSlide('Summary')
    bullets(
      p,
      [
        'Gear ratio = chainring teeth / cog teeth.',
        'A bigger rear cog gives a lower ratio: easier pedalling, less speed.',
        'Keep a steady cadence and shift before you need to.',
        'Avoid cross-chaining to protect the chain and keep shifting smooth.',
      ],
      MX,
      170,
    )
  }

  // 14 Questions
  {
    const p = newSlide()
    p.drawRectangle({ x: 0, y: 0, width: 24, height: H, color: ACCENT })
    text(p, 'Questions?', 80, 290, 60, bold)
    p.drawLine({
      start: { x: 80, y: Y(320) },
      end: { x: 240, y: Y(320) },
      thickness: 5,
      color: ACCENT,
    })
  }

  if (pageNo !== TOTAL) throw new Error(`expected ${TOTAL} slides, built ${pageNo}`)
  const out = join(dirname(fileURLToPath(import.meta.url)), 'deck.pdf')
  writeFileSync(out, await doc.save())
  console.log(`wrote ${out} (${pageNo} slides)`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
