// Block merging, docs/pack-format.md §2.2. Pure: simple boxes in, blocks out.
// All coordinates share one unit and have their origin top-left (y grows downwards).

import { joinLines } from './text.ts'

export interface TextBox {
  str: string
  x: number
  y: number
  w: number
  h: number
}

export interface MergedBlock {
  text: string
  x: number
  y: number
  w: number
  h: number
  /** Mean line height of the block. */
  fontSize: number
}

export const MERGE_PARAMS = {
  /** Same line: vertical centres differ by less than this x the smaller height. */
  lineCentreTol: 0.5,
  /** Same line: horizontal gap less than this x the larger height. */
  lineGapMax: 1.0,
  /** Join items with a space when the gap exceeds this x height. */
  spaceGap: 0.15,
  /** Same block: vertical gap between lines less than this x line height. */
  blockGapMax: 0.6,
  /** Same block: x-ranges overlap at least this share of the narrower line. */
  blockOverlapMin: 0.3,
  /** Same block: font sizes differ by less than this share. */
  fontDiffMax: 0.2,
  /** Lines overlapping vertically by more than this x height are not stacked text. */
  blockOverlapNeg: 0.5,
  /** Reading order: blocks whose tops differ by less than this x height share a row. */
  rowTol: 0.5,
} as const

interface Line {
  items: TextBox[]
  x0: number
  x1: number
  y0: number
  y1: number
  sumCy: number
  minH: number
  maxH: number
  text: string
}

const P = MERGE_PARAMS

function buildLines(boxes: TextBox[]): Line[] {
  const items = boxes
    .filter((b) => b.str.trim() !== '' && b.w >= 0 && b.h > 0)
    .sort((a, b) => a.y + a.h / 2 - (b.y + b.h / 2) || a.x - b.x)
  const lines: Line[] = []
  for (const it of items) {
    const cy = it.y + it.h / 2
    let best: Line | null = null
    let bestGap = Number.POSITIVE_INFINITY
    for (const ln of lines) {
      const lcy = ln.sumCy / ln.items.length
      if (Math.abs(lcy - cy) >= P.lineCentreTol * Math.min(ln.minH, it.h)) continue
      const gap = Math.max(it.x - ln.x1, ln.x0 - (it.x + it.w), 0)
      if (gap >= P.lineGapMax * Math.max(ln.maxH, it.h)) continue
      if (gap < bestGap) {
        best = ln
        bestGap = gap
      }
    }
    if (best) {
      best.items.push(it)
      best.x0 = Math.min(best.x0, it.x)
      best.x1 = Math.max(best.x1, it.x + it.w)
      best.y0 = Math.min(best.y0, it.y)
      best.y1 = Math.max(best.y1, it.y + it.h)
      best.sumCy += cy
      best.minH = Math.min(best.minH, it.h)
      best.maxH = Math.max(best.maxH, it.h)
    } else {
      lines.push({
        items: [it],
        x0: it.x,
        x1: it.x + it.w,
        y0: it.y,
        y1: it.y + it.h,
        sumCy: cy,
        minH: it.h,
        maxH: it.h,
        text: '',
      })
    }
  }
  for (const ln of lines) {
    ln.items.sort((a, b) => a.x - b.x)
    let text = ''
    let prev: TextBox | null = null
    for (const it of ln.items) {
      if (prev) {
        const gap = it.x - (prev.x + prev.w)
        const h = Math.max(prev.h, it.h)
        const hasSpace = /\s$/.test(text) || /^\s/.test(it.str)
        if (gap > P.spaceGap * h && !hasSpace) text += ' '
      }
      text += it.str
      prev = it
    }
    ln.text = text
  }
  return lines
}

const lineH = (l: Line) => l.y1 - l.y0

/** Merge pdf.js-style text boxes into blocks, in reading order. */
export function mergeBlocks(boxes: TextBox[]): MergedBlock[] {
  const lines = buildLines(boxes).sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0)
  const groups: Line[][] = []
  for (const ln of lines) {
    let best: Line[] | null = null
    let bestScore = Number.POSITIVE_INFINITY
    for (const g of groups) {
      const last = g[g.length - 1] as Line
      const h = Math.max(lineH(ln), lineH(last))
      const gap = ln.y0 - last.y1
      if (gap >= P.blockGapMax * h || gap <= -P.blockOverlapNeg * h) continue
      const overlap = Math.min(ln.x1, last.x1) - Math.max(ln.x0, last.x0)
      const narrower = Math.min(ln.x1 - ln.x0, last.x1 - last.x0)
      if (narrower <= 0 || overlap < P.blockOverlapMin * narrower) continue
      if (Math.abs(lineH(ln) - lineH(last)) >= P.fontDiffMax * h) continue
      const score = Math.abs(gap)
      if (score < bestScore) {
        best = g
        bestScore = score
      }
    }
    if (best) best.push(ln)
    else groups.push([ln])
  }

  const blocks: MergedBlock[] = groups.map((g) => {
    const x0 = Math.min(...g.map((l) => l.x0))
    const x1 = Math.max(...g.map((l) => l.x1))
    const y0 = Math.min(...g.map((l) => l.y0))
    const y1 = Math.max(...g.map((l) => l.y1))
    return {
      text: joinLines(g.map((l) => l.text)),
      x: x0,
      y: y0,
      w: x1 - x0,
      h: y1 - y0,
      fontSize: g.reduce((s, l) => s + lineH(l), 0) / g.length,
    }
  })
  return readingOrder(blocks.filter((b) => b.text !== ''))
}

/** Top to bottom; blocks whose tops are within a row tolerance are ordered left to right. */
export function readingOrder(blocks: MergedBlock[]): MergedBlock[] {
  const sorted = [...blocks].sort((a, b) => a.y - b.y || a.x - b.x)
  const out: MergedBlock[] = []
  let i = 0
  while (i < sorted.length) {
    const first = sorted[i] as MergedBlock
    const row: MergedBlock[] = [first]
    let j = i + 1
    while (
      j < sorted.length &&
      (sorted[j] as MergedBlock).y - first.y < P.rowTol * first.fontSize
    ) {
      row.push(sorted[j] as MergedBlock)
      j++
    }
    row.sort((a, b) => a.x - b.x)
    out.push(...row)
    i = j
  }
  return out
}
