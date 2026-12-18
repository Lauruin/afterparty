/** Entry of `GET /api/sessions` (server `sessions-store.ts`). */
export interface PastSession {
  id: string
  code: string
  packSlug: string
  packTitle: string
  startedAt: string
  endedAt: string
  players: number
  rounds: number
}

/** `2026-12-16 10:00` from an ISO timestamp, in the viewer's local time. Empty when invalid. */
export function formatSessionTime(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}
