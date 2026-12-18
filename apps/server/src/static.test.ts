import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { contentType, safeJoin } from './static.ts'

describe('safeJoin', () => {
  const root = resolve('/srv/web')

  it('resolves paths inside the root', () => {
    expect(safeJoin(root, '/index.html')).toBe(join(root, 'index.html'))
    expect(safeJoin(root, '/assets/a%20b.js')).toBe(join(root, 'assets', 'a b.js'))
    expect(safeJoin(root, '/')).toBe(root)
  })

  it('refuses traversal, encoded separators, backslashes and NUL', () => {
    expect(safeJoin(root, '/../etc/passwd')).toBeNull()
    expect(safeJoin(root, '/%2e%2e/%2e%2e/etc/passwd')).toBeNull()
    expect(safeJoin(root, '/assets/..%2F..%2Fsecret')).toBeNull()
    expect(safeJoin(root, '/a%5C..%5Cb')).toBeNull()
    expect(safeJoin(root, '/a%00.js')).toBeNull()
    expect(safeJoin(root, '/%E0%A4%A')).toBeNull()
  })
})

describe('contentType', () => {
  it('maps common web types', () => {
    expect(contentType('a.js')).toMatch(/javascript/)
    expect(contentType('a.WEBP')).toBe('image/webp')
    expect(contentType('a.unknown')).toBe('application/octet-stream')
  })
})
