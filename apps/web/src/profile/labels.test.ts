import { ACCESSORIES, AVATAR_COLORS } from '@afterparty/theme'
import { describe, expect, it } from 'vitest'
import de from '../i18n/de.json'
import en from '../i18n/en.json'
import { cosmeticLabelKey } from './labels.ts'

function lookup(dict: unknown, key: string): unknown {
  return key
    .split('.')
    .reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], dict)
}

describe('cosmeticLabelKey', () => {
  it('has an English and a German name for every accessory and colour', () => {
    const items = [
      ...ACCESSORIES.map((id) => ({ kind: 'accessory' as const, id })),
      ...AVATAR_COLORS.map((id) => ({ kind: 'color' as const, id })),
    ]
    for (const item of items) {
      const key = cosmeticLabelKey(item)
      expect(typeof lookup(en, key), `en ${key}`).toBe('string')
      expect(typeof lookup(de, key), `de ${key}`).toBe('string')
    }
  })
})
