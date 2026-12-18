import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import de from './de.json'
import en from './en.json'

function flatten(obj: unknown, prefix = ''): string[] {
  if (obj === null || typeof obj !== 'object') return [prefix]
  return Object.entries(obj).flatMap(([k, v]) => flatten(v, prefix ? `${prefix}.${k}` : k))
}

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name)
    return statSync(p).isDirectory() ? walk(p) : [p]
  })
}

describe('locales', () => {
  const enKeys = flatten(en).sort()
  const deKeys = flatten(de).sort()

  it('en and de have exactly the same keys', () => {
    expect(deKeys).toEqual(enKeys)
  })

  it('no value is empty', () => {
    for (const locale of [en, de]) {
      for (const key of flatten(locale)) {
        const value = key
          .split('.')
          .reduce<unknown>((o, k) => (o as Record<string, unknown>)[k], locale)
        expect(typeof value === 'string' && value.length > 0, key).toBe(true)
      }
    }
  })

  it('every t() key used in src/**/*.tsx exists in en.json', () => {
    const srcDir = join(import.meta.dirname, '..')
    const known = new Set(enKeys)
    const missing: string[] = []
    for (const file of walk(srcDir).filter((f) => f.endsWith('.tsx'))) {
      const text = readFileSync(file, 'utf8')
      for (const m of text.matchAll(/\bt\(\s*(['"`])([^'"`]+)\1/g)) {
        const key = m[2] as string
        if (key.includes('${')) {
          // dynamic key: every expansion of the template prefix must exist
          const prefix = key.slice(0, key.indexOf('${'))
          if (![...known].some((k) => k.startsWith(prefix))) missing.push(`${file}: ${key}`)
        } else if (!known.has(key) && !known.has(`${key}_one`)) missing.push(`${file}: ${key}`)
      }
    }
    expect(missing).toEqual([])
  })
})
