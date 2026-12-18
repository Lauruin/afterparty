import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { itemSchema } from '@afterparty/pack-schema'
import { z } from 'zod'
import { planSchema, reviewSchema } from './schemas.ts'

/** Bump when the cached step format or the pipeline logic changes meaning. */
export const CACHE_VERSION = 1

/** Everything that changes a run's output; the cache key is a hash of it. Never the API key. */
export type CacheSettings = {
  pdfSha256: string
  provider: string
  model: string
  /** Distinguishes servers that serve the same model name (OpenAI-compatible base URL). */
  endpoint?: string
  instructions?: string
  slides: number[] | null
  batchSize: number
  maxRepairs: number
  review: boolean
  /** Hash of both system prompts: an edited guide or skill invalidates the cache. */
  promptHash: string
}

export function sha256(text: string): string {
  return createHash('sha256').update(text).digest('hex')
}

export function cacheKey(s: CacheSettings): string {
  return sha256(JSON.stringify({ v: CACHE_VERSION, ...s })).slice(0, 24)
}

/** `<pack>/.cache/generator/<key>/`: gitignored, safe to delete, resumes a cancelled run. */
export function cacheDir(packDir: string, key: string): string {
  return join(packDir, '.cache', 'generator', key)
}

export const cachedPlanSchema = z.object({ plan: planSchema, model: z.string() })
export const cachedBatchSchema = z.object({
  items: z.array(itemSchema),
  dropped: z.array(z.object({ item: z.unknown(), problems: z.array(z.string()) })),
  findings: reviewSchema.shape.findings,
  model: z.string(),
})
export type CachedBatch = z.infer<typeof cachedBatchSchema>

export type StepCache = {
  read<T>(name: string, schema: z.ZodType<T>): T | null
  write(name: string, value: unknown): void
}

/** File-backed step cache; unreadable or outdated entries count as missing. */
export function fileCache(dir: string): StepCache {
  return {
    read(name, schema) {
      const path = join(dir, `${name}.json`)
      if (!existsSync(path)) return null
      try {
        const r = schema.safeParse(JSON.parse(readFileSync(path, 'utf8')))
        return r.success ? r.data : null
      } catch {
        return null
      }
    },
    write(name, value) {
      mkdirSync(dir, { recursive: true })
      const path = join(dir, `${name}.json`)
      writeFileSync(`${path}.tmp`, `${JSON.stringify(value)}\n`)
      renameSync(`${path}.tmp`, path)
    },
  }
}

export const noCache: StepCache = { read: () => null, write: () => {} }

export function clearCache(dir: string): void {
  rmSync(dir, { recursive: true, force: true })
}
