export type StudioCategoryId = 'create' | 'play' | 'options'
export type StudioMenuItemId =
  'generate' | 'import' | 'review' | 'start' | 'history' | 'ai' | 'voice' | 'players' | 'characters'

export interface StudioMenuItem {
  id: StudioMenuItemId
  category: StudioCategoryId
  /** Route of the page. */
  to: string
  /** A glyph that renders in every theme. */
  icon: string
}

export const STUDIO_CATEGORIES: readonly StudioCategoryId[] = ['create', 'play', 'options']

export const STUDIO_MENU: readonly StudioMenuItem[] = [
  { id: 'generate', category: 'create', to: '/studio/create/generate', icon: '✦' },
  { id: 'import', category: 'create', to: '/studio/create/import', icon: '⇩' },
  { id: 'review', category: 'create', to: '/studio/create/review', icon: '☑' },
  { id: 'start', category: 'play', to: '/studio/play', icon: '▶' },
  { id: 'history', category: 'play', to: '/studio/play/history', icon: '☰' },
  { id: 'ai', category: 'options', to: '/studio/options/ai', icon: '◎' },
  { id: 'voice', category: 'options', to: '/studio/options/voice', icon: '♪' },
  { id: 'players', category: 'options', to: '/studio/options/players', icon: '☺' },
  { id: 'characters', category: 'options', to: '/studio/sprites', icon: '✎' },
]

export function menuItemsOf(c: StudioCategoryId): StudioMenuItem[] {
  return STUDIO_MENU.filter((i) => i.category === c)
}

/** Which category and page a pathname belongs to; the Studio home has neither. */
export function activeMenu(pathname: string): {
  category: StudioCategoryId | null
  item: StudioMenuItemId | null
} {
  const path = pathname.replace(/\/+$/, '')
  if (path === '/studio/local-ai') return { category: 'options', item: 'ai' }
  const exact = STUDIO_MENU.find((i) => i.to === path)
  if (exact) return { category: exact.category, item: exact.id }
  // Category roots and unknown pages inside a category fall back to its default page.
  const root = /^\/studio\/(create|play|options)(\/|$)/.exec(path)
  if (root) {
    const category = root[1] as StudioCategoryId
    return { category, item: menuItemsOf(category)[0]?.id ?? null }
  }
  return { category: null, item: null }
}
