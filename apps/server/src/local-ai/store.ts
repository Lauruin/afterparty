import { existsSync, readFileSync, statSync } from 'node:fs'
import { mkdir, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { z } from 'zod'
import { VARIANTS } from './llama-release.ts'
import { type ModelPreset, PRESET_IDS } from './presets.ts'

/**
 * The models dir (env MODELS_DIR, default `<repo>/models`, gitignored):
 *   local-ai.json                      settings: active preset, installed llama-server
 *   <presetId>/manifest.json           pinned revision, sizes and sha256 of the two files
 *   <presetId>/<gguf>, <mmproj>        verified files (`.part` while downloading)
 *   llama.cpp/<tag>-<variant>/         extracted release
 */

const fileSchema = z.strictObject({
  name: z.string().min(1),
  size: z.number().int().nonnegative(),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
})
export const manifestSchema = z.strictObject({
  presetId: z.enum(PRESET_IDS),
  repo: z.string(),
  revision: z.string().min(1),
  files: z.strictObject({ gguf: fileSchema, mmproj: fileSchema }),
})
export type Manifest = z.infer<typeof manifestSchema>

export const settingsSchema = z.strictObject({
  activePreset: z.enum(PRESET_IDS).nullable(),
  runtime: z
    .strictObject({
      tag: z.string(),
      variant: z.enum(VARIANTS),
      /** Path of llama-server relative to the models dir. */
      binary: z.string(),
    })
    .nullable(),
})
export type Settings = z.infer<typeof settingsSchema>

const DEFAULT_SETTINGS: Settings = { activePreset: null, runtime: null }

function readJson<T>(path: string, schema: z.ZodType<T>): T | null {
  try {
    const r = schema.safeParse(JSON.parse(readFileSync(path, 'utf8')))
    return r.success ? r.data : null
  } catch {
    return null
  }
}

async function writeJsonAtomic(path: string, value: unknown) {
  const tmp = `${path}.tmp`
  await writeFile(tmp, `${JSON.stringify(value, null, 2)}\n`)
  await rename(tmp, path)
}

function sizeOf(path: string): number | null {
  try {
    return statSync(path).size
  } catch {
    return null
  }
}

export function createModelStore(modelsDir: string) {
  const settingsPath = join(modelsDir, 'local-ai.json')
  const presetDir = (id: string) => join(modelsDir, id)
  const manifestPath = (id: string) => join(presetDir(id), 'manifest.json')

  const store = {
    dir: modelsDir,
    presetDir,
    settings(): Settings {
      return readJson(settingsPath, settingsSchema) ?? DEFAULT_SETTINGS
    },
    async updateSettings(patch: Partial<Settings>) {
      await mkdir(modelsDir, { recursive: true })
      await writeJsonAtomic(settingsPath, { ...store.settings(), ...patch })
    },
    manifest(id: string): Manifest | null {
      const m = readJson(manifestPath(id), manifestSchema)
      return m?.presetId === id ? m : null
    },
    async writeManifest(m: Manifest) {
      await mkdir(presetDir(m.presetId), { recursive: true })
      await writeJsonAtomic(manifestPath(m.presetId), m)
    },
    /** Bytes on disk per preset: finished files plus `.part` files. */
    downloadedBytes(p: ModelPreset): number {
      let n = 0
      for (const f of [p.gguf, p.mmproj]) {
        const full = join(presetDir(p.id), f)
        n += sizeOf(full) ?? sizeOf(`${full}.part`) ?? 0
      }
      return n
    },
    /** Both files present with the sizes of the manifest (sha256 was checked when they were written). */
    installed(p: ModelPreset): boolean {
      const m = store.manifest(p.id)
      if (!m) return false
      return [m.files.gguf, m.files.mmproj].every(
        (f) => sizeOf(join(presetDir(p.id), f.name)) === f.size,
      )
    },
    paths(p: ModelPreset) {
      return { model: join(presetDir(p.id), p.gguf), mmproj: join(presetDir(p.id), p.mmproj) }
    },
    async remove(p: ModelPreset) {
      await rm(presetDir(p.id), { recursive: true, force: true })
      if (store.settings().activePreset === p.id) await store.updateSettings({ activePreset: null })
    },
    /** The downloaded llama-server, if its file still exists. */
    downloadedBinary(): string | null {
      const rt = store.settings().runtime
      if (!rt) return null
      const full = join(modelsDir, rt.binary)
      return existsSync(full) ? full : null
    },
  }
  return store
}

export type ModelStore = ReturnType<typeof createModelStore>
