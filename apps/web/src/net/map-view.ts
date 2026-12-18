import { MODE_CATALOGUE } from '@afterparty/engine'
import { parseJson } from './snapshot.ts'

/** Session-map helpers for the web; the map view itself is `MapView` in `@afterparty/engine`. */

export interface PlanEntry {
  modeId: string
}

const CATEGORY_BY_MODE = new Map<string, string>(MODE_CATALOGUE.map((m) => [m.id, m.category]))

export function categoryOf(modeId: string): string | undefined {
  return CATEGORY_BY_MODE.get(modeId)
}

/** The planned rounds from `state.planView` (entries without a mode id are dropped). */
export function parsePlan(json: string): PlanEntry[] {
  const v = parseJson<unknown>(json)
  if (!Array.isArray(v)) return []
  return v.flatMap((e) =>
    e && typeof e === 'object' && typeof (e as PlanEntry).modeId === 'string'
      ? [{ modeId: (e as PlanEntry).modeId }]
      : [],
  )
}
