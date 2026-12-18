import { type GenSettings, serializeGenSettings } from './generation.ts'

const KEY_FIELDS = ['anthropicKey', 'customKey'] as const

/**
 * What to store after a settings change: the known fields as `serializeGenSettings` writes them
 * (keys only when "remember" is on), on top of whatever other fields the stored JSON has, so a
 * newer or foreign field is not dropped by this page. Stored keys never survive "remember" off.
 */
export function mergeStoredSettings(raw: string | null, next: GenSettings): string {
  let old: Record<string, unknown> = {}
  try {
    const d: unknown = raw ? JSON.parse(raw) : null
    if (typeof d === 'object' && d !== null && !Array.isArray(d)) old = d as Record<string, unknown>
  } catch {
    // broken JSON: start from the known fields
  }
  for (const k of KEY_FIELDS) delete old[k]
  return JSON.stringify({ ...old, ...(JSON.parse(serializeGenSettings(next)) as object) })
}
