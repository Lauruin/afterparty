import { SPRITE_ID_RE } from './constants.ts'

const MAX_ID = 40

/** `My Hero (v2)` -> `my-hero-v2`: lowercase kebab-case matching SPRITE_ID_RE; `sprites` when nothing is left. */
export function slugifyName(name: string): string {
  const slug = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_ID)
    .replace(/-+$/g, '')
  return slug || 'sprites'
}

/** `base` if free, else `base-2`, `base-3`, ... (base is shortened so the id stays within 40 characters). */
export function uniqueId(base: string, existing: Iterable<string>): string {
  const taken = new Set(existing)
  const root = SPRITE_ID_RE.test(base) ? base : slugifyName(base)
  if (!taken.has(root)) return root
  for (let n = 2; ; n++) {
    const suffix = `-${n}`
    const id = root.slice(0, MAX_ID - suffix.length).replace(/-+$/g, '') + suffix
    if (!taken.has(id)) return id
  }
}
