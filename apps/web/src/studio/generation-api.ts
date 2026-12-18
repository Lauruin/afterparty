import type { EngineView } from './engines.ts'
import type { DeckDraft, JobView, StartBody } from './generation.ts'

/** A failed request with the server's `{error}` text (English; shown as detail under a title). */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
  }
}

export async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, init)
  const body = (await r.json().catch(() => ({}))) as T & { error?: string }
  if (!r.ok) throw new ApiError(r.status, body.error ?? `HTTP ${r.status}`)
  return body
}

export type GenerationState = {
  jobs: JobView[]
  managed: { available: boolean }
  /** Saved external engines (T7.14), without keys. */
  engines: EngineView[]
  maxUploadBytes: number
}

export const fetchGeneration = () => call<GenerationState>('/api/generate')

export const fetchDecks = async () =>
  (await call<{ decks: DeckDraft[] }>('/api/generate/decks')).decks

/** Sends the file as the raw body (no multipart); the server checks size and magic bytes. */
export async function uploadDeck(file: File, slug: string): Promise<JobView> {
  const q = new URLSearchParams({ name: file.name })
  if (slug) q.set('slug', slug)
  const { job } = await call<{ job: JobView }>(`/api/generate/upload?${q}`, {
    method: 'POST',
    headers: { 'content-type': 'application/octet-stream' },
    body: file,
  })
  return job
}

/** The key travels only in this request body; the server keeps it in memory for this job. */
export async function startGeneration(body: StartBody): Promise<JobView> {
  const { job } = await call<{ job: JobView }>('/api/generate/jobs', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  return job
}

export async function cancelJob(id: string): Promise<JobView> {
  const { job } = await call<{ job: JobView }>(
    `/api/generate/jobs/${encodeURIComponent(id)}/cancel`,
    { method: 'POST' },
  )
  return job
}

/** `meta.generator` of an existing pack (for "Regenerate"). */
export async function fetchGeneratorMeta(
  slug: string,
): Promise<{ instructions?: string; slides?: number[] } | null> {
  const body = await call<{
    pack: { meta: { generator?: { instructions?: string; slides?: number[] } } }
  }>(`/api/packs/${encodeURIComponent(slug)}`)
  return body.pack.meta.generator ?? null
}
