import type { ItemType } from '@afterparty/pack-schema'

/** The Studio fetch helpers and pure helpers of item review and the plan preview (T1.11). */

/** An item as the server sends it: the shared fields plus whatever the type has. */
export interface ReviewedItem {
  id: string
  type: ItemType
  conceptIds: string[]
  difficulty: number
  slideRefs: number[]
  evidence: { slide: number; quote?: string; visual?: string }[]
  explanation: string
  origin: 'ai' | 'manual'
  [field: string]: unknown
}

export interface ReviewRow {
  item: ReviewedItem
  disabled: boolean
  /** Text edits of the presenter (empty = as generated). */
  patch: Record<string, unknown>
}

export interface ItemsView {
  slug: string
  items: ReviewRow[]
  concepts: { id: string; name: string }[]
  slides: { index: number; image: string }[]
}

export interface PlanRound {
  modeId: string
  slot: string
  itemIds: string[]
  estimatedSeconds: number
  teams: boolean
  reason: { key: string; params: Record<string, string | number> }
}

export interface PlanPreview {
  seed: number
  rounds: PlanRound[]
  warnings: string[]
}

/** Item fields the presenter may edit, in the order they are shown (same list as the server). */
export const EDITABLE_FIELDS = [
  'prompt',
  'statement',
  'word',
  'answer',
  'truth',
  'reason',
  'leftLabel',
  'rightLabel',
  'discussionPrompt',
  'hint',
  'explanation',
] as const

/** The editable text fields this item has (string values only), with their current text. */
export function editableFields(item: ReviewedItem): { field: string; value: string }[] {
  return EDITABLE_FIELDS.flatMap((field) => {
    const value = item[field]
    return typeof value === 'string' ? [{ field, value }] : []
  })
}

/** The line that names the item in the list: its question, statement or word. */
export function itemTitle(item: ReviewedItem): string {
  for (const f of ['prompt', 'statement', 'word', 'truth'] as const) {
    const v = item[f]
    if (typeof v === 'string' && v) return v
  }
  return item.id
}

/** Rows grouped by item type, in the order of first appearance; each group knows its disabled count. */
export function groupByType(
  rows: readonly ReviewRow[],
): { type: ItemType; rows: ReviewRow[]; disabled: number }[] {
  const groups = new Map<ItemType, ReviewRow[]>()
  for (const r of rows) {
    const list = groups.get(r.item.type)
    if (list) list.push(r)
    else groups.set(r.item.type, [r])
  }
  return [...groups].map(([type, list]) => ({
    type,
    rows: list,
    disabled: list.filter((r) => r.disabled).length,
  }))
}

/** Only the fields that differ from the item's current text; empty when nothing changed. */
export function changedTexts(
  item: ReviewedItem,
  draft: Record<string, string>,
): Record<string, string> {
  const out: Record<string, string> = {}
  for (const { field, value } of editableFields(item)) {
    const next = draft[field]?.trim()
    if (next !== undefined && next !== '' && next !== value) out[field] = next
  }
  return out
}

/** Edits to send: the item's earlier edits plus the changed ones (the server replaces the patch). */
export function mergePatch(
  earlier: Record<string, unknown>,
  changed: Record<string, string>,
): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(earlier)) if (typeof v === 'string') out[k] = v
  return { ...out, ...changed }
}

export const slideImageUrl = (slug: string, image: string) =>
  `/packs/${encodeURIComponent(slug)}/slides/${encodeURIComponent(image)}`

async function send<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, init)
  const body = (await r.json().catch(() => ({}))) as T & { error?: string }
  if (!r.ok) throw new Error(body.error ?? `HTTP ${r.status}`)
  return body
}

const post = (body: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
})

export const fetchItems = (slug: string) =>
  send<ItemsView>(`/api/packs/${encodeURIComponent(slug)}/items`)

/** `status` toggles the item; `patch` replaces its text edits (`null` removes them). */
export type OverrideChange = {
  itemId: string
  status?: 'active' | 'disabled'
  patch?: Record<string, string> | null
}

export const changeOverride = (slug: string, change: OverrideChange) =>
  send<ItemsView>(`/api/packs/${encodeURIComponent(slug)}/overrides`, post(change))

export const fetchPlanPreview = (body: unknown) =>
  send<PlanPreview>('/api/plan-preview', post(body))

/** Translation key and arguments of a director warning (`key` or `key:arg`). */
export function warningParts(w: string): { key: string; arg: string } {
  const i = w.indexOf(':')
  return i < 0 ? { key: w, arg: '' } : { key: w.slice(0, i), arg: w.slice(i + 1) }
}
