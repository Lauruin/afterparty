import { CANVAS_UNITS } from './strokes.ts'

/** Pointer position on the square canvas in canvas units, clamped; null when the box has no size. */
export function canvasPoint(
  rect: { left: number; top: number; width: number; height: number },
  clientX: number,
  clientY: number,
): [number, number] | null {
  if (rect.width === 0 || rect.height === 0) return null
  const clamp = (v: number) => Math.min(CANVAS_UNITS, Math.max(0, v))
  return [
    clamp(Math.round(((clientX - rect.left) / rect.width) * CANVAS_UNITS)),
    clamp(Math.round(((clientY - rect.top) / rect.height) * CANVAS_UNITS)),
  ]
}

/** A mouse reports a point per pixel (even more with coalesced events); skip near-duplicates. */
export const MIN_POINT_DISTANCE = 4

/** True when `pt` is at least `min` canvas units away from `last` (or there is no last point). */
export function farEnough(
  last: readonly [number, number] | null,
  pt: readonly [number, number],
  min = MIN_POINT_DISTANCE,
): boolean {
  if (!last) return true
  return Math.hypot(pt[0] - last[0], pt[1] - last[1]) >= min
}

/**
 * Should this pointer start a stroke? Primary button of a mouse, any pen or touch contact;
 * a right/middle click, or a second finger, must not draw.
 */
export function startsStroke(e: { button: number; isPrimary: boolean }): boolean {
  return e.isPrimary && e.button === 0
}

/** Does this pointer event belong to the stroke in progress? Other fingers neither draw nor end it. */
export function ownsStroke(stroke: { pointerId: number } | null, pointerId: number): boolean {
  return stroke !== null && stroke.pointerId === pointerId
}
