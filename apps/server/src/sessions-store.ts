import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { z } from 'zod'

/** Saved session results (`content/sessions/<date>-<CODE>.json`, written by the round runner). */

/** File id: `2026-12-16-ABCD`; the only shape that ever reaches the file system (no traversal). */
export const sessionIdSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}-[A-Z0-9]{4,8}$/)

export interface SessionListEntry {
  id: string
  code: string
  packSlug: string
  packTitle: string
  startedAt: string
  endedAt: string
  players: number
  rounds: number
}

const MAX_LISTED = 100

const resultSchema = z.looseObject({
  code: z.string(),
  packSlug: z.string(),
  players: z.array(z.unknown()).default([]),
  startedAt: z.string(),
  endedAt: z.string(),
  report: z.looseObject({
    packTitle: z.string().default(''),
    plan: z.array(z.unknown()).default([]),
  }),
})

async function readResult(dir: string, id: string) {
  try {
    const raw = JSON.parse(await readFile(join(dir, `${id}.json`), 'utf8')) as unknown
    const parsed = resultSchema.safeParse(raw)
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}

/**
 * Ids to read for the list: the newest `max` by date, plus every other id from the oldest day kept,
 * because the code part of an id (`2026-12-16-ABCD`) says nothing about the time of day.
 */
export function idsToList(names: readonly string[], max = MAX_LISTED): string[] {
  const ids = names
    .filter((n) => n.endsWith('.json'))
    .map((n) => n.slice(0, -5))
    .filter((id) => sessionIdSchema.safeParse(id).success)
    .sort()
    .reverse()
  const last = ids[max - 1]
  if (!last) return ids
  const cutDay = last.slice(0, 10)
  return ids.filter((id, i) => i < max || id.slice(0, 10) === cutDay)
}

/** Newest first by start time (ties by id), at most `max` entries. */
export function newestFirst<T extends { id: string; startedAt: string }>(
  entries: readonly T[],
  max = MAX_LISTED,
): T[] {
  const time = (e: T) => {
    const t = Date.parse(e.startedAt)
    return Number.isNaN(t) ? 0 : t
  }
  return [...entries].sort((a, b) => time(b) - time(a) || b.id.localeCompare(a.id)).slice(0, max)
}

/** Newest first. Files that are unreadable or have no report (older than D51) are left out. */
export async function listSessions(dir: string): Promise<SessionListEntry[]> {
  let names: string[]
  try {
    names = await readdir(dir)
  } catch {
    return []
  }
  const entries = await Promise.all(
    idsToList(names).map(async (id): Promise<SessionListEntry | null> => {
      const r = await readResult(dir, id)
      if (!r) return null
      return {
        id,
        code: r.code,
        packSlug: r.packSlug,
        packTitle: r.report.packTitle,
        startedAt: r.startedAt,
        endedAt: r.endedAt,
        players: r.players.length,
        rounds: r.report.plan.length,
      }
    }),
  )
  return newestFirst(entries.filter((e): e is SessionListEntry => e !== null))
}

/** The saved report of one session (the `report` object), or null. */
export async function readSessionReport(dir: string, id: string): Promise<unknown | null> {
  const r = await readResult(dir, id)
  return r ? r.report : null
}
