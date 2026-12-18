/** A pack slug: the folder name under `content/packs/` (lowercase kebab-case, max 40). */
export const SLUG_RE = /^[a-z0-9-]{1,40}$/

/**
 * `My Deck (v2).pdf` -> `my-deck-v2`: lowercase kebab-case, [a-z0-9-], max 40 characters.
 * A `.pdf`/`.pptx` extension and any folder part are dropped; `deck` when nothing is left.
 * Shared by `pnpm ingest`, the Studio upload route and the Studio form (no Node imports).
 */
export function slugFromFileName(file: string): string {
  const name = file.split(/[\\/]/).pop() ?? ''
  const stem = name.replace(/\.(pdf|pptx)$/i, '')
  const slug = stem
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '')
  return slug || 'deck'
}
