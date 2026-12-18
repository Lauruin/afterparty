/** Pure geometry of the session map (T6.1, D68): node layout, walk progress, figure cluster. */

export interface Point {
  x: number
  y: number
}

/** Most stick figures drawn on the map; the rest become a "+N" chip. */
export const MAX_MAP_FIGURES = 24

/** Nodes per row: one row up to 6 rounds, then two, then three rows (snake order). */
export function nodesPerRow(count: number): number {
  if (count <= 6) return Math.max(1, count)
  if (count <= 12) return Math.ceil(count / 2)
  return Math.ceil(count / 3)
}

/**
 * Node centres on a snaking path inside `width × height` (rows alternate direction so the path
 * never jumps back across the map). A small deterministic wobble keeps it hand-drawn.
 */
export function layoutNodes(count: number, width: number, height: number, pad = 120): Point[] {
  if (count <= 0) return []
  const perRow = nodesPerRow(count)
  const rows = Math.ceil(count / perRow)
  const innerW = Math.max(0, width - 2 * pad)
  const innerH = Math.max(0, height - 2 * pad)
  const out: Point[] = []
  for (let i = 0; i < count; i++) {
    const row = Math.floor(i / perRow)
    const col = i % perRow
    const rowLen = Math.min(perRow, count - row * perRow)
    const c = row % 2 === 0 ? col : perRow - 1 - col
    // A short last row keeps the grid spacing of the full rows.
    const slots = perRow
    const x = pad + (slots === 1 ? innerW / 2 : (innerW * c) / (slots - 1))
    const rowY = rows === 1 ? innerH / 2 : (innerH * row) / (rows - 1)
    const wobble = rowLen > 1 ? Math.sin(i * 1.9) * Math.min(26, innerH / 8) : 0
    out.push({ x: Math.round(x), y: Math.round(pad + rowY + wobble) })
  }
  return out
}

export function easeInOut(p: number): number {
  const c = Math.min(1, Math.max(0, p))
  return c * c * (3 - 2 * c)
}

/** Point at fraction `p` (0..1, clamped) on the straight line a → b. */
export function pointAlong(a: Point, b: Point, p: number): Point {
  const c = Math.min(1, Math.max(0, p))
  return { x: a.x + (b.x - a.x) * c, y: a.y + (b.y - a.y) * c }
}

/**
 * Walk progress 0..1 after `elapsedMs`: waits `delayMs` at the start, then eases to the end.
 * `walkMs <= 0` means no walk: the figures are already there.
 */
export function walkProgress(elapsedMs: number, walkMs: number, delayMs = 0): number {
  if (walkMs <= 0) return 1
  return easeInOut((elapsedMs - delayMs) / walkMs)
}

/** How many figures to draw and how many players are hidden behind "+N". */
export function figureCap(total: number, max = MAX_MAP_FIGURES): { shown: number; extra: number } {
  const n = Math.max(0, Math.floor(total))
  const shown = Math.min(n, Math.max(0, max))
  return { shown, extra: n - shown }
}

/** Offsets of `count` figures in a compact, slightly staggered grid centred on (0, 0). */
export function clusterOffsets(count: number, spacing: number): Point[] {
  if (count <= 0) return []
  const cols = Math.min(count, Math.max(1, Math.ceil(Math.sqrt(count * 1.6))))
  const rows = Math.ceil(count / cols)
  const out: Point[] = []
  for (let i = 0; i < count; i++) {
    const row = Math.floor(i / cols)
    const inRow = Math.min(cols, count - row * cols)
    const col = i % cols
    const stagger = row % 2 === 0 ? 0 : spacing * 0.25
    out.push({
      x: Math.round((col - (inRow - 1) / 2) * spacing + stagger),
      y: Math.round((row - (rows - 1) / 2) * spacing * 0.8),
    })
  }
  return out
}
