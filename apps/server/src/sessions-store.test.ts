import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { idsToList, listSessions, newestFirst } from './sessions-store.ts'

describe('idsToList', () => {
  it('keeps only valid session ids, newest day first', () => {
    expect(
      idsToList(['2026-12-16-ABCD.json', 'notes.txt', '../x.json', '2026-12-17-ZZZZ.json']),
    ).toEqual(['2026-12-17-ZZZZ', '2026-12-16-ABCD'])
  })

  it('keeps every id of the oldest day it reaches, not just the first by code', () => {
    const names = ['2026-12-17-AAAA', '2026-12-16-BBBB', '2026-12-16-CCCC', '2026-12-15-DDDD']
    expect(
      idsToList(
        names.map((n) => `${n}.json`),
        2,
      ),
    ).toEqual(['2026-12-17-AAAA', '2026-12-16-CCCC', '2026-12-16-BBBB'])
  })

  it('returns all ids below the limit and none for an empty dir', () => {
    expect(idsToList(['2026-12-16-ABCD.json'], 5)).toEqual(['2026-12-16-ABCD'])
    expect(idsToList([])).toEqual([])
  })
})

describe('newestFirst', () => {
  const e = (id: string, startedAt: string) => ({ id, startedAt })

  it('sorts by start time, not by the random code in the id', () => {
    const list = [
      e('2026-12-17-AAAA', '2026-12-17T07:00:00Z'),
      e('2026-12-17-ZZZZ', '2026-12-17T06:00:00Z'),
      e('2026-12-17-MMMM', '2026-12-17T10:00:00Z'),
    ]
    expect(newestFirst(list).map((x) => x.id)).toEqual([
      '2026-12-17-MMMM',
      '2026-12-17-AAAA',
      '2026-12-17-ZZZZ',
    ])
  })

  it('puts invalid times last, breaks ties by id and applies the limit', () => {
    const list = [
      e('2026-12-17-BBBB', 'garbage'),
      e('2026-12-17-AAAA', '2026-12-17T07:00:00Z'),
      e('2026-12-17-CCCC', '2026-12-17T07:00:00Z'),
    ]
    expect(newestFirst(list).map((x) => x.id)).toEqual([
      '2026-12-17-CCCC',
      '2026-12-17-AAAA',
      '2026-12-17-BBBB',
    ])
    expect(newestFirst(list, 1)).toHaveLength(1)
  })
})

describe('listSessions', () => {
  it('lists saved sessions newest first and skips unreadable files', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'ap-sessions-'))
    const save = (id: string, startedAt: string) =>
      writeFile(
        join(dir, `${id}.json`),
        JSON.stringify({
          code: id.slice(11),
          packSlug: 'p',
          players: [{}, {}],
          startedAt,
          endedAt: startedAt,
          report: { packTitle: 'Pack', plan: [{}] },
        }),
      )
    await save('2026-12-17-AAAA', '2026-12-17T07:00:00Z')
    await save('2026-12-17-ZZZZ', '2026-12-17T06:00:00Z')
    await save('2026-12-17-MMMM', '2026-12-17T10:00:00Z')
    await writeFile(join(dir, '2026-12-17-BROKEN.json'), '{')
    const list = await listSessions(dir)
    expect(list.map((x) => x.code)).toEqual(['MMMM', 'AAAA', 'ZZZZ'])
    expect(list[0]).toMatchObject({ players: 2, rounds: 1, packTitle: 'Pack' })
  })

  it('returns an empty list when the folder is missing', async () => {
    expect(await listSessions(join(tmpdir(), 'ap-does-not-exist-2632'))).toEqual([])
  })
})
