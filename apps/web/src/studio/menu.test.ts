import { describe, expect, it } from 'vitest'
import de from '../i18n/de.json'
import en from '../i18n/en.json'
import { activeMenu, menuItemsOf, STUDIO_CATEGORIES, STUDIO_MENU } from './menu.ts'

type Menu = {
  categories: Record<string, { label: string; hint: string }>
  items: Record<string, { label: string; hint: string }>
}
const menus: [string, Menu][] = [
  ['en', (en.studio as unknown as { menu: Menu }).menu],
  ['de', (de.studio as unknown as { menu: Menu }).menu],
]

describe('studio menu', () => {
  it('lists the categories in order', () => {
    expect(STUDIO_CATEGORIES).toEqual(['create', 'play', 'options'])
  })

  it('has unique routes below /studio', () => {
    const paths = STUDIO_MENU.map((i) => i.to)
    expect(new Set(paths).size).toBe(paths.length)
    for (const p of paths) expect(p.startsWith('/studio/')).toBe(true)
  })

  it('groups items by category', () => {
    expect(menuItemsOf('create').map((i) => i.id)).toEqual(['generate', 'import', 'review'])
    expect(menuItemsOf('play').map((i) => i.id)).toEqual(['start', 'history'])
    expect(menuItemsOf('options').map((i) => i.id)).toEqual([
      'ai',
      'voice',
      'players',
      'characters',
    ])
    expect(STUDIO_MENU.find((i) => i.id === 'characters')?.to).toBe('/studio/sprites')
  })

  for (const [lang, menu] of menus) {
    it(`has ${lang} labels and hints for every category and item`, () => {
      for (const c of STUDIO_CATEGORIES) {
        expect(menu.categories[c]?.label, c).toBeTruthy()
        expect(menu.categories[c]?.hint, c).toBeTruthy()
      }
      for (const i of STUDIO_MENU) {
        expect(menu.items[i.id]?.label, i.id).toBeTruthy()
        expect(menu.items[i.id]?.hint, i.id).toBeTruthy()
      }
    })
  }

  describe('activeMenu', () => {
    it('finds every menu route', () => {
      for (const i of STUDIO_MENU) {
        expect(activeMenu(i.to)).toEqual({ category: i.category, item: i.id })
      }
    })
    it('maps the home to nothing', () => {
      expect(activeMenu('/studio')).toEqual({ category: null, item: null })
      expect(activeMenu('/studio/')).toEqual({ category: null, item: null })
    })
    it('maps the Local AI manager to Options > AI', () => {
      expect(activeMenu('/studio/local-ai')).toEqual({ category: 'options', item: 'ai' })
    })
    it('maps the sprite editor to Options > Characters', () => {
      expect(activeMenu('/studio/sprites')).toEqual({ category: 'options', item: 'characters' })
    })
    it('falls back to the category default', () => {
      expect(activeMenu('/studio/create')).toEqual({ category: 'create', item: 'generate' })
      expect(activeMenu('/studio/play/nope')).toEqual({ category: 'play', item: 'start' })
      expect(activeMenu('/studio/options')).toEqual({ category: 'options', item: 'ai' })
    })
    it('ignores other paths', () => {
      expect(activeMenu('/host/ABCD')).toEqual({ category: null, item: null })
    })
  })
})
