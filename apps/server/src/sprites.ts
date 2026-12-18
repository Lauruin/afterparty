import { randomBytes } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import {
  SPRITE_ID_RE,
  type SpritePack,
  type SpritePackSummary,
  spritePackSchema,
  summarizePack,
} from '@afterparty/sprites'
import type { SessionSetup } from './game/messages.ts'
import { HttpError, type Route, readJsonBody, requireStudio, sendJson } from './http-util.ts'

/** Largest sprite pack upload (6 frames x 4 animations of up to 60k chars each fit well below). */
export const MAX_SPRITE_BODY_BYTES = 2 * 1024 * 1024

/**
 * Sprite packs (pixel-art editor): one JSON file per pack, `<dir>/<id>.json`, frames are PNG
 * data URLs. Writes go through a temp file + rename so a crash never leaves half a pack.
 */
export class SpriteStore {
  constructor(readonly dir: string) {}

  private fileOf(id: string): string | null {
    return SPRITE_ID_RE.test(id) ? join(this.dir, `${id}.json`) : null
  }

  private read(file: string, id: string): SpritePack | null {
    try {
      const parsed = spritePackSchema.safeParse(JSON.parse(readFileSync(file, 'utf8')))
      return parsed.success && parsed.data.id === id ? parsed.data : null
    } catch {
      return null
    }
  }

  list(): SpritePackSummary[] {
    let names: string[]
    try {
      names = readdirSync(this.dir)
    } catch {
      return []
    }
    const out: SpritePackSummary[] = []
    for (const name of names) {
      if (!name.endsWith('.json')) continue
      const id = name.slice(0, -'.json'.length)
      const file = this.fileOf(id)
      if (!file) continue
      const pack = this.read(file, id)
      if (pack) out.push(summarizePack(pack, this.updatedAt(id) ?? undefined))
    }
    return out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id))
  }

  get(id: string): SpritePack | null {
    const file = this.fileOf(id)
    return file ? this.read(file, id) : null
  }

  has(id: string): boolean {
    const file = this.fileOf(id)
    return file !== null && existsSync(file)
  }

  /** Validates, stamps `updatedAt` and writes the pack atomically. Throws on an invalid pack. */
  put(pack: SpritePack): SpritePack {
    const parsed = spritePackSchema.parse(pack)
    const saved: SpritePack = { ...parsed, updatedAt: new Date().toISOString() }
    const file = this.fileOf(saved.id)
    if (!file) throw new Error('invalid sprite id')
    mkdirSync(this.dir, { recursive: true })
    const tmp = join(this.dir, `.${saved.id}.${randomBytes(6).toString('hex')}.tmp`)
    try {
      writeFileSync(tmp, JSON.stringify(saved))
      renameSync(tmp, file)
    } catch (e) {
      rmSync(tmp, { force: true })
      throw e
    }
    return saved
  }

  remove(id: string): boolean {
    const file = this.fileOf(id)
    if (!file || !existsSync(file)) return false
    rmSync(file, { force: true })
    return true
  }

  /** File mtime as an ISO string; null when the pack does not exist. */
  updatedAt(id: string): string | null {
    const file = this.fileOf(id)
    if (!file) return null
    try {
      return statSync(file).mtime.toISOString()
    } catch {
      return null
    }
  }
}

/**
 * The setup with `settings.spritePack` kept only when that pack exists in the store, else
 * ''. The room state then never points host and phones at a pack that cannot be loaded.
 */
export function withKnownSpritePack(
  setup: SessionSetup,
  store: SpriteStore | undefined,
): SessionSetup {
  const wanted = setup.settings?.spritePack
  if (wanted === undefined) return setup
  const known = wanted !== '' && store?.has(wanted) === true
  return { ...setup, settings: { ...setup.settings, spritePack: known ? wanted : '' } }
}

function validId(id: string): string {
  if (!SPRITE_ID_RE.test(id)) throw new HttpError(400, 'invalid sprite id')
  return id
}

/**
 * `/api/sprites` routes. List, save and delete need the Studio; reading one pack is public
 * because the host screen and the phones load the active pack with it.
 */
export function spriteRoutes(store: SpriteStore, studioPassword: string | undefined): Route[] {
  return [
    {
      method: 'GET',
      pattern: /^\/api\/sprites$/,
      handler: (req, res) => {
        requireStudio(req, studioPassword)
        sendJson(res, 200, { sprites: store.list() })
      },
    },
    {
      method: 'GET',
      pattern: /^\/api\/sprites\/([^/]+)$/,
      handler: (_req, res, [id = '']) => {
        const pack = store.get(validId(id))
        if (!pack) throw new HttpError(404, 'sprite pack not found')
        sendJson(res, 200, pack, { 'cache-control': 'no-cache' })
      },
    },
    {
      method: 'PUT',
      pattern: /^\/api\/sprites\/([^/]+)$/,
      handler: async (req, res, [id = '']) => {
        requireStudio(req, studioPassword)
        validId(id)
        const parsed = spritePackSchema.safeParse(await readJsonBody(req, MAX_SPRITE_BODY_BYTES))
        if (!parsed.success) throw new HttpError(400, 'invalid sprite pack')
        if (parsed.data.id !== id) throw new HttpError(400, 'sprite id does not match the path')
        sendJson(res, 200, store.put(parsed.data))
      },
    },
    {
      method: 'DELETE',
      pattern: /^\/api\/sprites\/([^/]+)$/,
      handler: (req, res, [id = '']) => {
        requireStudio(req, studioPassword)
        if (!store.remove(validId(id))) throw new HttpError(404, 'sprite pack not found')
        sendJson(res, 200, { ok: true })
      },
    },
  ]
}
