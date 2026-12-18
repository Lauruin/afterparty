/** Session-map timing (T6.1, D68): pure, so the round runner and its tests share one rule. */

/** Base length of the map phase at timeScale 1. */
export const MAP_BASE_MS = 5000
/** The walk on the host map lasts at most this long; the rest is a short rest at the new node. */
export const MAP_WALK_MAX_MS = 4000

/** Phase length scaled by the session time scale (accessibility: slower sessions get longer). */
export function mapDurationMs(timeScale: number, baseMs = MAP_BASE_MS): number {
  return Math.max(0, Math.round(baseMs * timeScale))
}

/** Walk time: ~4 s, never more than 80 % of the phase, so the arrival is visible. */
export function mapWalkMs(totalMs: number): number {
  return Math.min(MAP_WALK_MAX_MS, Math.round(totalMs * 0.8))
}
