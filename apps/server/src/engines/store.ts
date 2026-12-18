import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { mkdir, rename, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { z } from 'zod'
import { httpUrl, modelName } from '../generate/requests.ts'
import {
  ENGINE_KINDS,
  engineIdSchema,
  MAX_ENGINES,
  type SaveBody,
  type StoredEngine,
  sameAddress,
} from './schema.ts'

const storedSchema = z.strictObject({
  id: engineIdSchema,
  name: z.string().min(1).max(40),
  kind: z.enum(ENGINE_KINDS),
  baseUrl: httpUrl,
  model: modelName,
  apiKey: z.string().min(1).max(400).optional(),
})
const fileSchema = z.strictObject({
  version: z.literal(1),
  engines: z.array(storedSchema).max(MAX_ENGINES),
})

/** A refused change (name taken, too many engines, unknown id) with its HTTP status. */
export class EngineStoreError extends Error {
  constructor(
    message: string,
    readonly status: 404 | 409,
  ) {
    super(message)
  }
}

export type EngineStore = ReturnType<typeof createEngineStore>

/**
 * Saved engines in one JSON file (`<content>/engines.json`, mode 0600, gitignored): the only
 * place an engine's API key is kept. Writes are serialised and atomic (temp file + rename); an
 * unreadable file reads as "no engines" and is replaced by the next save.
 */
export function createEngineStore(file: string) {
  let queue: Promise<unknown> = Promise.resolve()

  function read(): StoredEngine[] {
    if (!existsSync(file)) return []
    try {
      const r = fileSchema.safeParse(JSON.parse(readFileSync(file, 'utf8')))
      return r.success ? r.data.engines : []
    } catch {
      return []
    }
  }

  async function write(engines: StoredEngine[]) {
    await mkdir(dirname(file), { recursive: true })
    const tmp = `${file}.tmp`
    await writeFile(tmp, `${JSON.stringify({ version: 1, engines }, null, 2)}\n`, { mode: 0o600 })
    await rename(tmp, file)
  }

  /** Runs read-modify-write steps one after the other. */
  function serial<T>(fn: () => Promise<T>): Promise<T> {
    const run = queue.then(fn, fn)
    queue = run.catch(() => undefined)
    return run
  }

  return {
    list: read,
    get: (id: string) => read().find((e) => e.id === id),

    /** Adds an engine, or updates the one with `input.id`. Returns the stored engine. */
    save(input: SaveBody): Promise<StoredEngine> {
      return serial(async () => {
        const all = read()
        const old = input.id ? all.find((e) => e.id === input.id) : undefined
        if (input.id && !old) throw new EngineStoreError('engine not found', 404)
        const clash = all.find(
          (e) => e.id !== input.id && e.name.toLowerCase() === input.name.toLowerCase(),
        )
        if (clash) throw new EngineStoreError(`an engine named "${clash.name}" exists already`, 409)
        if (!old && all.length >= MAX_ENGINES) {
          throw new EngineStoreError(`at most ${MAX_ENGINES} engines: remove one first`, 409)
        }
        // A saved key follows its address: a changed address never inherits it.
        const kept = old && sameAddress(old.baseUrl, input.baseUrl) ? old.apiKey : undefined
        const apiKey = input.apiKey === undefined ? kept : input.apiKey || undefined
        const next: StoredEngine = {
          id: old?.id ?? randomBytes(6).toString('hex'),
          name: input.name,
          kind: input.kind,
          baseUrl: input.baseUrl,
          model: input.model,
          ...(apiKey ? { apiKey } : {}),
        }
        await write(old ? all.map((e) => (e.id === old.id ? next : e)) : [...all, next])
        return next
      })
    },

    remove(id: string): Promise<boolean> {
      return serial(async () => {
        const all = read()
        if (!all.some((e) => e.id === id)) return false
        await write(all.filter((e) => e.id !== id))
        return true
      })
    },
  }
}
