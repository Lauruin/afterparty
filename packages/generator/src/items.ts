import {
  type Ingest,
  ITEM_ID_PREFIX,
  type Item,
  type ItemType,
  itemSchema,
  type PackJson,
  validatePackContent,
} from '@afterparty/pack-schema'
import type { z } from 'zod'
import { draftItemSchema } from './schemas.ts'

/**
 * Validator warnings that are about one item and that the model can fix: during generation
 * they are treated as errors (verbatim evidence, give-away option length, taboo/hint leaks).
 */
export const REPAIRABLE_WARNINGS = new Set([
  'quote-not-found',
  'mcq-length-skew',
  'term-in-taboo',
  'term-in-hint',
])

/** Hands out `<prefix>-NNN` ids per type. */
export class IdCounter {
  private readonly next = new Map<ItemType, number>()
  take(type: ItemType): string {
    const n = (this.next.get(type) ?? 0) + 1
    this.next.set(type, n)
    return `${ITEM_ID_PREFIX[type]}-${String(n).padStart(3, '0')}`
  }
}

export function formatZodIssues(error: z.ZodError): string[] {
  return error.issues.map((i) => {
    const path = i.path.map(String).join('.')
    return path ? `${path}: ${i.message}` : i.message
  })
}

/** Drops `id` and `origin`: we set both, and a model may echo them from a repair message. */
export function withoutIds(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return raw
  const { id: _id, origin: _origin, ...rest } = raw as Record<string, unknown>
  return rest
}

export type Converted = { ok: true; item: Item } | { ok: false; raw: unknown; problems: string[] }

/** One model-written item → a pack item with an id and `origin: "ai"`, or its schema problems. */
export function toItem(raw: unknown, ids: IdCounter): Converted {
  const d = draftItemSchema.safeParse(withoutIds(raw))
  if (!d.success) return { ok: false, raw, problems: formatZodIssues(d.error) }
  const r = itemSchema.safeParse({ ...d.data, id: ids.take(d.data.type), origin: 'ai' })
  if (!r.success) return { ok: false, raw, problems: formatZodIssues(r.error) }
  return { ok: true, item: r.data }
}

export type ItemProblem = { item: unknown; problems: string[] }
export type CheckResult = { valid: Item[]; invalid: ItemProblem[] }

/**
 * Runs the pack validator (docs/pack-format.md §6) on items in memory against the planned
 * pack, plus the generation rule that every item refers to at least one selected slide.
 */
export function checkItems(
  items: readonly Item[],
  ctx: { ingest: Ingest; pack: PackJson; selected: ReadonlySet<number> | null },
): CheckResult {
  const { errors, warnings } = validatePackContent({
    ingest: ctx.ingest,
    pack: ctx.pack,
    items: [...items],
  })
  const problems = new Map<string, string[]>()
  const add = (id: string, message: string) => {
    const list = problems.get(id) ?? []
    // Validator messages start with the (batch-local) id; the item is shown next to them.
    list.push(message.startsWith(`${id}: `) ? message.slice(id.length + 2) : message)
    problems.set(id, list)
  }
  for (const e of errors) if (e.itemId) add(e.itemId, e.message)
  for (const w of warnings)
    if (w.itemId && REPAIRABLE_WARNINGS.has(w.code)) add(w.itemId, w.message)
  if (ctx.selected) {
    const list = [...ctx.selected].join(', ')
    for (const it of items) {
      if (!it.slideRefs.some((s) => ctx.selected?.has(s))) {
        add(it.id, `slideRefs must include one of the selected slides (${list})`)
      }
    }
  }
  const valid: Item[] = []
  const invalid: ItemProblem[] = []
  for (const it of items) {
    const p = problems.get(it.id)
    if (p) invalid.push({ item: it, problems: p })
    else valid.push(it)
  }
  return { valid, invalid }
}
