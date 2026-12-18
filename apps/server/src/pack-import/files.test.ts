import { describe, expect, it } from 'vitest'
import {
  capIssues,
  classifyName,
  collectFiles,
  displayName,
  MAX_JSON_DEPTH,
  MAX_JSON_VALUES,
  parseJsonFile,
  unsafeJson,
} from './files.ts'

describe('classifyName', () => {
  it('matches pack.json and item files by base name, case-insensitively', () => {
    expect(classifyName('pack.json')).toEqual({ kind: 'pack' })
    expect(classifyName('my-deck/PACK.JSON')).toEqual({ kind: 'pack' })
    expect(classifyName('items/mcq.json')).toEqual({ kind: 'items', type: 'mcq' })
    expect(classifyName('deck\\items\\OddOneOut.json')).toEqual({
      kind: 'items',
      type: 'oddOneOut',
    })
    expect(classifyName('spoterror.json')).toEqual({ kind: 'items', type: 'spotError' })
  })

  it('never yields a path: traversal and absolute names only change the classification', () => {
    expect(classifyName('../../etc/pack.json')).toEqual({ kind: 'pack' })
    expect(classifyName('/abs/items/term.json')).toEqual({ kind: 'items', type: 'term' })
    expect(classifyName('C:\\x\\..\\items\\bluff.json')).toEqual({ kind: 'items', type: 'bluff' })
    expect(classifyName('items/mcq.json\u0000.png')).toEqual({ kind: 'ignored' })
    expect(classifyName('items/../..')).toEqual({ kind: 'ignored' })
  })

  it('ignores non-pack files and macOS resource forks; other JSON may be a combined pack', () => {
    expect(classifyName('ingest.json')).toEqual({ kind: 'ignored' })
    expect(classifyName('overrides.json')).toEqual({ kind: 'ignored' })
    expect(classifyName('review.md')).toEqual({ kind: 'ignored' })
    expect(classifyName('slides/001.png')).toEqual({ kind: 'ignored' })
    expect(classifyName('__MACOSX/deck/items/mcq.json')).toEqual({ kind: 'ignored' })
    expect(classifyName('items/._mcq.json')).toEqual({ kind: 'ignored' })
    expect(classifyName('.json')).toEqual({ kind: 'ignored' })
    expect(classifyName('answer.json')).toEqual({ kind: 'other-json' })
    expect(classifyName('items/quiz.json')).toEqual({ kind: 'other-json' })
  })

  it('shows names on one line without control characters', () => {
    expect(displayName('a\\b/../c\nd.json')).toBe('a/b/c?d.json')
    expect(displayName('x'.repeat(500)).length).toBe(200)
    expect(displayName('..')).toBe('?')
  })
})

describe('parseJsonFile', () => {
  it('accepts a BOM and reports bad JSON without echoing the text', () => {
    expect(parseJsonFile('\uFEFF[1]', 'items/mcq.json')).toEqual({ ok: true, value: [1] })
    const bad = parseJsonFile('{"secret": "sk-abc", oops}', 'pack.json')
    expect(bad.ok).toBe(false)
    if (!bad.ok) {
      expect(bad.issue.code).toBe('invalid-json')
      expect(bad.issue.message).not.toContain('sk-abc')
      expect(bad.issue.message).toMatch(/^pack\.json: invalid JSON/)
    }
  })

  it('refuses prototype keys and deep nesting', () => {
    const proto = parseJsonFile('[{"a": {"__proto__": {"polluted": true}}}]', 'items/mcq.json')
    expect(proto.ok).toBe(false)
    if (!proto.ok) expect(proto.issue.code).toBe('unsafe-json')
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
    expect(parseJsonFile('{"constructor": {"prototype": 1}}', 'pack.json').ok).toBe(false)
    const deep = `${'['.repeat(MAX_JSON_DEPTH + 1)}${']'.repeat(MAX_JSON_DEPTH + 1)}`
    expect(parseJsonFile(deep, 'pack.json').ok).toBe(false)
    const ok = `${'['.repeat(MAX_JSON_DEPTH)}${']'.repeat(MAX_JSON_DEPTH)}`
    expect(parseJsonFile(ok, 'pack.json').ok).toBe(true)
  })

  it('survives very deep nesting without a stack overflow', () => {
    const n = 200_000
    const r = parseJsonFile(`${'['.repeat(n)}${']'.repeat(n)}`, 'pack.json')
    expect(r.ok).toBe(false)
    expect(unsafeJson({ a: [{ b: 1 }] })).toBeNull()
    expect(unsafeJson(new Array(MAX_JSON_VALUES).fill(0))).toMatch(/more than/)
  })

  it('refuses files above 3 MB', () => {
    const r = parseJsonFile(`"${'x'.repeat(3 * 1024 * 1024)}"`, 'items/mcq.json')
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.issue.code).toBe('import-too-large')
  })
})

describe('collectFiles', () => {
  const pack = JSON.stringify({ schemaVersion: 1 })

  it('sorts files into pack.json and item arrays, ignoring the rest', () => {
    const c = collectFiles([
      { name: 'deck/pack.json', text: pack },
      { name: 'deck/items/mcq.json', text: '[]' },
      { name: 'deck/ingest.json', text: '{}' },
      { name: 'notes.json', text: '{"a": 1}' },
      { name: 'README.md', text: '#' },
    ])
    expect(c.errors).toEqual([])
    expect(c.content.pack).toEqual({ schemaVersion: 1 })
    expect([...c.content.items.keys()]).toEqual(['mcq'])
    expect(c.accepted).toEqual(['deck/pack.json', 'deck/items/mcq.json'])
    expect(c.ignored).toEqual(['deck/ingest.json', 'notes.json', 'README.md'])
  })

  it('reads one combined document of any name', () => {
    const c = collectFiles([
      {
        name: 'answer.json',
        text: JSON.stringify({ pack: { schemaVersion: 1 }, items: { mcq: [], bogus: [] } }),
      },
    ])
    expect(c.errors).toEqual([])
    expect(c.content.pack).toEqual({ schemaVersion: 1 })
    expect([...c.content.items.keys()]).toEqual(['mcq'])
    expect(c.ignored).toEqual(['answer.json: items.bogus'])
  })

  it('reports duplicates, conflicts, bad JSON and an empty import', () => {
    const dup = collectFiles([
      { name: 'a/items/mcq.json', text: '[]' },
      { name: 'b/items/MCQ.json', text: '[]' },
    ])
    expect(dup.errors.map((e) => e.code)).toEqual(['import-duplicate'])
    const conflict = collectFiles([
      { name: 'pack.json', text: pack },
      { name: 'all.json', text: JSON.stringify({ pack: {}, items: {} }) },
    ])
    expect(conflict.errors.map((e) => e.code)).toEqual(['import-conflict'])
    const bad = collectFiles([{ name: 'items/term.json', text: '[' }])
    expect(bad.errors).toMatchObject([{ code: 'invalid-json', file: 'items/term.json' }])
    expect(collectFiles([{ name: 'x.txt', text: '' }]).errors.map((e) => e.code)).toEqual([
      'import-no-files',
    ])
  })

  it('says why a lone answer file was not used (syntax error, prototype key, wrong shape)', () => {
    const trailing = collectFiles([{ name: 'answer.json', text: '{"pack": {}, "items": {},}' }])
    expect(trailing.errors.map((e) => e.code)).toEqual(['invalid-json', 'import-no-files'])
    expect(trailing.errors[0]?.file).toBe('answer.json')
    const proto = collectFiles([
      { name: 'answer.json', text: '{"pack": {"__proto__": {"x": 1}}, "items": {}}' },
    ])
    expect(proto.errors.map((e) => e.code)).toEqual(['unsafe-json', 'import-no-files'])
    const shape = collectFiles([{ name: 'answer.json', text: '{"pack": {}, "items": []}' }])
    expect(shape.errors.map((e) => e.code)).toEqual(['import-not-a-pack', 'import-no-files'])
    // Next to real pack files, other JSON stays silently ignored.
    const mixed = collectFiles([
      { name: 'pack.json', text: pack },
      { name: 'notes.json', text: '{' },
    ])
    expect(mixed.errors).toEqual([])
    expect(mixed.ignored).toEqual(['notes.json'])
  })

  it('reports a name sent twice (a zip may list one entry twice)', () => {
    const twice = collectFiles([
      { name: 'pack.json', text: pack },
      { name: 'pack.json', text: pack },
    ])
    expect(twice.errors.map((e) => e.code)).toEqual(['import-duplicate'])
  })
})

describe('capIssues', () => {
  it('keeps a response small and says how many were left out', () => {
    const many = Array.from({ length: 1000 }, (_, i) => ({ code: 'x', message: `e${i}` }))
    const out = capIssues(many)
    expect(out).toHaveLength(301)
    expect(out.at(-1)?.message).toMatch(/700 more/)
    expect(capIssues(many.slice(0, 3))).toHaveLength(3)
  })
})
