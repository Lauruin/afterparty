import { z } from 'zod'

/** Ollama (MIT) as an alternative backend (D53): which of its installed models can see images. */

export const DEFAULT_OLLAMA_URL = 'http://127.0.0.1:11434'

export type OllamaView =
  | { reachable: false; url: string }
  | { reachable: true; url: string; models: { name: string; sizeBytes: number }[] }

const tagsSchema = z.object({
  models: z.array(z.object({ name: z.string(), size: z.number().optional() })),
})
const showSchema = z.object({ capabilities: z.array(z.string()).optional() })

const MAX_MODELS = 40

/**
 * `GET /api/tags` lists the installed models, `POST /api/show` tells their capabilities; models
 * with `vision` are returned. Unreachable (not installed, not running) is a normal answer.
 */
export async function listOllamaVision(
  url: string,
  doFetch: typeof fetch = fetch,
  timeoutMs = 2000,
): Promise<OllamaView> {
  const get = async (path: string, body?: unknown) => {
    const r = await doFetch(`${url}${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: body === undefined ? {} : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    })
    if (!r.ok) throw new Error(`HTTP ${r.status}`)
    return (await r.json()) as unknown
  }
  let tags: z.infer<typeof tagsSchema>
  try {
    tags = tagsSchema.parse(await get('/api/tags'))
  } catch {
    return { reachable: false, url }
  }
  const models: { name: string; sizeBytes: number }[] = []
  for (const m of tags.models.slice(0, MAX_MODELS)) {
    try {
      const show = showSchema.parse(await get('/api/show', { model: m.name }))
      if (show.capabilities?.includes('vision')) {
        models.push({ name: m.name.slice(0, 200), sizeBytes: m.size ?? 0 })
      }
    } catch {
      // skip models Ollama cannot describe
    }
  }
  return { reachable: true, url, models }
}
