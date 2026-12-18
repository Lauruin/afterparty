import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterAll } from 'vitest'

export const VALID_DIR = join(import.meta.dirname, 'fixtures', 'valid')

const tmpDirs: string[] = []
afterAll(() => {
  for (const d of tmpDirs.splice(0)) rmSync(d, { recursive: true, force: true })
})

export type Files = Map<string, unknown>

function walk(dir: string, prefix = ''): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name), `${prefix}${e.name}/`) : [`${prefix}${e.name}`],
  )
}

/** All JSON files of the valid fixture, keyed by relative path. */
export function readValid(): Files {
  return new Map(
    walk(VALID_DIR)
      .filter((f) => f.endsWith('.json'))
      .map((f) => [f, JSON.parse(readFileSync(join(VALID_DIR, f), 'utf8')) as unknown]),
  )
}

/** Sets `path` ("0.options.1", "pages.2.hasTextLayer") inside a file's JSON. */
export function setAt(files: Files, file: string, path: string, value: unknown): void {
  const keys = path === '' ? [] : path.split('.')
  if (keys.length === 0) {
    files.set(file, value)
    return
  }
  let cur = files.get(file) as Record<string, unknown>
  for (const k of keys.slice(0, -1)) cur = cur[k] as Record<string, unknown>
  const last = keys[keys.length - 1] as string
  if (value === undefined) delete cur[last]
  else cur[last] = value
}

export function getAt<T = unknown>(files: Files, file: string, path: string): T {
  let cur = files.get(file) as Record<string, unknown>
  for (const k of path === '' ? [] : path.split('.')) cur = cur[k] as Record<string, unknown>
  return cur as unknown as T
}

/** Writes the files to a fresh temp directory and returns its path. */
export function writePack(files: Files): string {
  const dir = mkdtempSync(join(tmpdir(), 'pack-schema-'))
  tmpDirs.push(dir)
  for (const [f, data] of files) {
    mkdirSync(dirname(join(dir, f)), { recursive: true })
    writeFileSync(
      join(dir, f),
      typeof data === 'string' ? data : `${JSON.stringify(data, null, 2)}\n`,
    )
  }
  return dir
}

/** Copy of the valid fixture, edited by `mutate`. */
export function mutatedPack(mutate: (files: Files) => void): string {
  const files = readValid()
  mutate(files)
  return writePack(files)
}

export function copyValid(): string {
  const dir = mkdtempSync(join(tmpdir(), 'pack-schema-'))
  tmpDirs.push(dir)
  cpSync(VALID_DIR, dir, { recursive: true })
  return dir
}
