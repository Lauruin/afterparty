import { type SpritePack, type SpritePackSummary, spritePackSchema } from '@afterparty/sprites'

/** A failed request; `status` 0 means the server could not be reached. */
export class SpritesApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
  }
}

const url = (id: string) => `/api/sprites/${encodeURIComponent(id)}`

async function call(input: string, init?: RequestInit): Promise<Response> {
  let r: Response
  try {
    r = await fetch(input, init)
  } catch (e) {
    throw new SpritesApiError(0, e instanceof Error ? e.message : String(e))
  }
  if (!r.ok) {
    const body = (await r.json().catch(() => ({}))) as { error?: unknown }
    throw new SpritesApiError(
      r.status,
      typeof body.error === 'string' ? body.error : `HTTP ${r.status}`,
    )
  }
  return r
}

export async function listSprites(): Promise<SpritePackSummary[]> {
  const body = (await (await call('/api/sprites')).json()) as { sprites: SpritePackSummary[] }
  return body.sprites
}

export async function getSprite(id: string): Promise<SpritePack> {
  const raw: unknown = await (await call(url(id), { cache: 'no-store' })).json()
  const parsed = spritePackSchema.safeParse(raw)
  if (!parsed.success) throw new SpritesApiError(422, 'Invalid sprite pack')
  return parsed.data
}

export async function putSprite(pack: SpritePack): Promise<void> {
  await call(url(pack.id), {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(pack),
  })
}

export async function deleteSprite(id: string): Promise<void> {
  await call(url(id), { method: 'DELETE' })
}

/**
 * Last-chance save while the page is going away. Browsers cap `keepalive` bodies at 64 KB, so a
 * big pack may not go out; the localStorage draft covers that case.
 */
export function putSpriteKeepalive(pack: SpritePack): void {
  const body = JSON.stringify(pack)
  if (body.length > 60_000) return
  fetch(url(pack.id), {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body,
    keepalive: true,
  }).catch(() => {})
}

/** Text for an error banner: the Studio's own wording for 401/403, else the server message. */
export function apiErrorMessage(e: unknown, forbidden: string): string {
  if (e instanceof SpritesApiError && (e.status === 401 || e.status === 403)) return forbidden
  return e instanceof Error ? e.message : String(e)
}
