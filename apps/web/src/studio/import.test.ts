import { ITEM_TYPES as SCHEMA_TYPES } from '@afterparty/pack-schema'
import { describe, expect, it } from 'vitest'
import {
  classifyFile,
  composeAgentPrompt,
  groupIssues,
  IMPORT_LIMITS,
  ITEM_TYPES,
  importCounts,
  importUrl,
  issuesToAgentText,
  planImport,
  readJsonBody,
} from './import.ts'

const f = (name: string, size = 100, rel = '') => ({ name, size, webkitRelativePath: rel })

describe('ITEM_TYPES', () => {
  it('matches the pack schema', () => {
    expect([...ITEM_TYPES]).toEqual([...SCHEMA_TYPES])
  })
})

describe('classifyFile', () => {
  it('recognises pack, item files and combined json', () => {
    expect(classifyFile(f('pack.json'))).toMatchObject({ role: 'pack', sendName: 'pack.json' })
    expect(classifyFile(f('mcq.json'))).toMatchObject({ role: 'items', sendName: 'items/mcq.json' })
    expect(classifyFile(f('mcq.json', 1, 'talk/items/mcq.json')).sendName).toBe('items/mcq.json')
    expect(classifyFile(f('everything.json'))).toMatchObject({
      role: 'combined',
      sendName: 'everything.json',
    })
    expect(classifyFile(f('pack.zip')).role).toBe('zip')
  })
  it('ignores what is not part of the result', () => {
    for (const [name, rel] of [
      ['ingest.json', 'talk/ingest.json'],
      ['overrides.json', ''],
      ['001.png', 'talk/slides/001.png'],
      ['slide.json', 'talk/slides/slide.json'],
      ['README.md', ''],
      ['.DS_Store', ''],
    ] as const) {
      expect(classifyFile(f(name, 1, rel)).role).toBe('ignored')
    }
  })
})

describe('planImport', () => {
  it('needs files', () => {
    expect(planImport([f('a.png')]).problem).toEqual({ code: 'noFiles' })
    expect(planImport([]).mode).toBeNull()
  })
  it('json mode with split files', () => {
    const p = planImport([f('pack.json'), f('mcq.json'), f('notes.txt')])
    expect(p.mode).toBe('json')
    expect(p.problem).toBeNull()
    expect(p.accepted).toHaveLength(2)
    expect(p.ignored).toHaveLength(1)
  })
  it('zip mode, alone only, one at a time', () => {
    expect(planImport([f('a.zip')])).toMatchObject({ mode: 'zip', problem: null })
    expect(planImport([f('a.zip'), f('pack.json')]).problem).toEqual({ code: 'zipMixed' })
    expect(planImport([f('a.zip'), f('b.zip')]).problem).toEqual({ code: 'multiZip' })
    expect(planImport([f('a.zip', IMPORT_LIMITS.maxZipBytes + 1)]).problem?.code).toBe('zipTooBig')
  })
  it('mirrors the json limits', () => {
    const many = Array.from({ length: 61 }, (_, i) => f(`x${i}.json`))
    expect(planImport(many).problem).toEqual({ code: 'tooManyFiles', max: 60 })
    expect(planImport([f('pack.json', IMPORT_LIMITS.maxFileBytes + 1)]).problem).toMatchObject({
      code: 'fileTooBig',
      name: 'pack.json',
    })
    const three = [1, 2, 3].map((i) => f(`c${i}.json`, 2.5 * 1024 * 1024))
    expect(planImport(three).problem?.code).toBe('totalTooBig')
  })
})

describe('request building', () => {
  it('builds the url', () => {
    expect(importUrl('my-talk', false)).toBe('/api/import?slug=my-talk&commit=1&replace=0')
    expect(importUrl('my-talk', true)).toContain('replace=1')
  })
  it('reads the json body, later files win on equal names', async () => {
    const file = (name: string, text: string) => ({ ...f(name), text: async () => text })
    const plan = planImport([
      file('pack.json', '{"a":1}'),
      file('mcq.json', '[]'),
      file('pack.json', '{"a":2}'),
    ])
    const body = JSON.parse(await readJsonBody(plan.accepted)) as {
      files: { name: string; text: string }[]
    }
    expect(body.files).toEqual([
      { name: 'pack.json', text: '{"a":2}' },
      { name: 'items/mcq.json', text: '[]' },
    ])
  })
})

describe('composeAgentPrompt', () => {
  it('returns the base without notes', () => {
    expect(composeAgentPrompt('BASE', '  \n ')).toBe('BASE')
  })
  it('appends trimmed and capped notes', () => {
    const out = composeAgentPrompt('BASE\n', ` ${'x'.repeat(3000)} `)
    expect(out.startsWith('BASE\n\n')).toBe(true)
    expect(out.length).toBeLessThan(2100)
  })
})

describe('issues', () => {
  const issues = [
    { code: 'a', message: 'one', file: 'items/mcq.json', itemId: 'mcq-001' },
    { code: 'b', message: 'two' },
    { code: 'c', message: 'three', file: 'items/mcq.json' },
  ]
  it('groups by file with file-less first and caps the list', () => {
    const { groups, hidden } = groupIssues(issues)
    expect(groups.map((g) => g.file)).toEqual([null, 'items/mcq.json'])
    expect(groups[1]?.issues).toHaveLength(2)
    expect(hidden).toBe(0)
    expect(groupIssues(issues, 2).hidden).toBe(1)
  })
  it('writes a fix request with every issue', () => {
    const text = issuesToAgentText(issues, 'my-talk')
    expect(text).toContain('"my-talk"')
    expect(text).toContain('[items/mcq.json / mcq-001] a: one')
    expect(text).toContain('- b: two')
    expect(text).toContain('ALL the files')
  })
})

describe('importCounts', () => {
  it('reads per type counts and skips unknown shapes', () => {
    expect(
      importCounts({ itemCount: 5, perType: { mcq: 3, term: 2, truefalse: 0, x: 9 } }),
    ).toEqual({
      total: 5,
      perType: [
        { type: 'mcq', count: 3 },
        { type: 'term', count: 2 },
      ],
    })
    expect(importCounts(null)).toEqual({ total: null, perType: [] })
    expect(importCounts({ perType: 'no' })).toEqual({ total: null, perType: [] })
  })
})
