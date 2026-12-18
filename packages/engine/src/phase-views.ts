import type { RecapView } from './adaptation.ts'

/**
 * Public views of the room phases between rounds (T6.1, T6.2, T6.4): the types the server
 * publishes in `modeView` and the parsers clients use on it, side by side (like `bets-view.ts`).
 * Parsers take parsed JSON and return null for anything invalid.
 */

/** Map phase: figures walk from `fromIndex` to `toIndex` (server: map-phase.ts). */
export interface MapView {
  fromIndex: number
  toIndex: number
  modeId: string
  walkMs: number
}

/** Shop phase: the map walk plus "N of M ready" (never who bought what). */
export interface ShopView extends MapView {
  ready: number
  total: number
}

/** A non-negative integer, or 0. */
export function countOf(v: unknown): number {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : 0
}

function isIndex(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0
}

function record(v: unknown): Record<string, unknown> | null {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null
}

export function parseMapView(data: unknown): MapView | null {
  const v = record(data)
  if (!v || !isIndex(v.fromIndex) || !isIndex(v.toIndex) || typeof v.modeId !== 'string')
    return null
  const walkMs = typeof v.walkMs === 'number' && v.walkMs >= 0 ? v.walkMs : 0
  return { fromIndex: v.fromIndex, toIndex: v.toIndex, modeId: v.modeId, walkMs }
}

/** The map walk plus "ready of total"; null when the map part is invalid. */
export function parseShopView(data: unknown): ShopView | null {
  const map = parseMapView(data)
  if (!map) return null
  const v = record(data) ?? {}
  const total = countOf(v.total)
  return { ...map, ready: Math.min(countOf(v.ready), total), total }
}

/** The `recap` field of a round-results view (T6.4); null when missing or invalid. */
export function parseRecapView(data: unknown): RecapView | null {
  const r = record(data)
  if (!r || typeof r.conceptId !== 'string' || typeof r.name !== 'string') return null
  if (typeof r.explanation !== 'string') return null
  const slide = typeof r.slide === 'number' && Number.isInteger(r.slide) && r.slide >= 1
  return {
    conceptId: r.conceptId,
    name: r.name,
    explanation: r.explanation,
    ...(slide ? { slide: r.slide as number } : {}),
  }
}
