import { join } from 'node:path'
import { createRng } from '@afterparty/engine'
import { loadPack } from '@afterparty/pack-schema'
import { describe, expect, it } from 'vitest'
import {
  allVoted,
  allWritten,
  ballotFor,
  createState,
  hideEntry,
  MAX_BALLOT,
  MIN_BALLOT,
  POINTS_PER_VOTE,
  POINTS_TOP_BONUS,
  privateView,
  publicView,
  scoreItem,
  startVote,
  startWrite,
  vote,
  type WrongState,
  writeEntry,
} from './logic.ts'

const pack = loadPack(join(import.meta.dirname, '../../../content/examples/bike-gears/pack'))
const items = pack.items.filter((i) => i.type === 'misconception')

function fresh(): WrongState {
  const s = createState(items)
  startWrite(s, 0)
  return s
}
const byText = (s: WrongState, text: string) => s.ballot?.find((b) => b.text === text)

describe('confidently-wrong logic', () => {
  it('builds tasks from misconception items', () => {
    expect(fresh().tasks.length).toBe(items.length)
  })

  it('refuses the truth and empty text; re-submit replaces', () => {
    const s = fresh()
    expect(writeEntry(s, 'a', s.tasks[0]!.truth, 1)).toBe('isTruth')
    expect(writeEntry(s, 'a', '  ', 1)).toBe('empty')
    expect(writeEntry(s, 'a', 'Because gears are magic', 1)).toBe('ok')
    expect(writeEntry(s, 'a', 'Because chains get tired', 2)).toBe('ok')
    expect(s.entries.a?.text).toBe('Because chains get tired')
    expect(allWritten(s, ['a', 'b'])).toBe(false)
  })

  it('fills the ballot with seeds, hides own entry, scores votes and the top bonus', () => {
    const s = fresh()
    writeEntry(s, 'a', 'Because gears are magic', 1)
    writeEntry(s, 'b', 'because gears are MAGIC!', 2)
    writeEntry(s, 'c', 'Chains get tired', 3)
    startVote(s, createRng(1), 1000, 25_000)
    expect(s.ballot!.length).toBe(MIN_BALLOT) // 2 merged player entries + 1 seed
    const magic = byText(s, 'Because gears are magic')!
    const tired = byText(s, 'Chains get tired')!
    const seed = s.ballot!.find((b) => b.authors.length === 0)!
    expect(magic.authors).toEqual(['a', 'b'])
    expect(ballotFor(s, 'a').some((b) => b.id === magic.id)).toBe(false)
    expect(vote(s, 'a', magic.id, 1100)).toBe(false)
    expect(vote(s, 'a', tired.id, 1100)).toBe(true)
    expect(vote(s, 'a', seed.id, 1200)).toBe(false) // one vote only
    vote(s, 'c', magic.id, 1300)
    vote(s, 'd', magic.id, 1300)
    vote(s, 'b', seed.id, 1300)
    expect(allVoted(s, ['a', 'b', 'c', 'd'])).toBe(true)
    const out = scoreItem(s, ['a', 'b', 'c', 'd'], 2000)
    const pts = Object.fromEntries(out.events.map((e) => [e.playerId, e.points]))
    expect(pts.a).toBe(2 * POINTS_PER_VOTE + POINTS_TOP_BONUS)
    expect(pts.b).toBe(2 * POINTS_PER_VOTE + POINTS_TOP_BONUS)
    expect(pts.c).toBe(POINTS_PER_VOTE)
    expect(pts.d).toBeUndefined()
    expect(out.log.every((l) => l.correct === null)).toBe(true)
    expect(privateView(s, 'truth', 'c').result).toEqual({
      points: POINTS_PER_VOTE,
      votes: 1,
      winner: false,
    })
  })

  it('no bonus without votes; a seed with most votes wins nothing', () => {
    const s = fresh()
    writeEntry(s, 'a', 'Because gears are magic', 1)
    startVote(s, createRng(2), 1000, 25_000)
    const seed = s.ballot!.find((b) => b.authors.length === 0)!
    vote(s, 'b', seed.id, 1100)
    const out = scoreItem(s, ['a', 'b'], 2000)
    expect(out.events).toEqual([])
    expect(s.results?.winners).toEqual([])
  })

  it('logs the text and origin of the picked entry for the report', () => {
    const s = fresh()
    writeEntry(s, 'a', 'Because gears are magic', 1)
    startVote(s, createRng(2), 1000, 25_000)
    const seed = s.ballot!.find((b) => b.authors.length === 0)!
    const mine = s.ballot!.find((b) => b.authors.length > 0)!
    vote(s, 'b', seed.id, 1100)
    vote(s, 'c', mine.id, 1100)
    const log = scoreItem(s, ['a', 'b', 'c'], 2000).log
    expect(log.find((l) => l.playerId === 'b')?.answer).toEqual({
      entry: seed.id,
      text: seed.text,
      seed: true,
    })
    expect(log.find((l) => l.playerId === 'c')?.answer).toMatchObject({ seed: false })
    expect(log.find((l) => l.playerId === 'a')?.answer).toBeNull()
  })

  it('samples at most 8 entries and drops hidden ones', () => {
    const s = fresh()
    const ids = Array.from({ length: 11 }, (_, i) => `p${i}`)
    ids.forEach((id, i) => {
      writeEntry(s, id, `wrong idea number ${i}`, i)
    })
    hideEntry(s, 'p0')
    startVote(s, createRng(3), 1000, 25_000)
    expect(s.ballot!.length).toBe(MAX_BALLOT)
    expect(byText(s, 'wrong idea number 0')).toBeUndefined()
    expect(writeEntry(s, 'p1', 'too late', 2000)).toBe('closed')
  })

  it('secret test: no authors or truth before the truth phase', () => {
    const s = fresh()
    const task = s.tasks[0]!
    writeEntry(s, 'alice', 'my sneaky take', 1)
    const write = JSON.stringify(publicView(s, 'write'))
    expect(write).not.toContain('my sneaky take')
    expect(write).not.toContain('alice')
    expect(write).not.toContain(task.truth)
    startVote(s, createRng(4), 1000, 25_000)
    const v = JSON.stringify(publicView(s, 'vote'))
    expect(v).not.toContain('alice')
    expect(v).not.toContain(task.truth)
    expect(v).not.toContain('authors')
    expect(JSON.stringify(privateView(s, 'vote', 'bob'))).not.toContain('alice')
    scoreItem(s, ['alice', 'bob'], 2000)
    const t = publicView(s, 'truth')
    expect(t?.reveal?.truth).toBe(task.truth)
    expect(JSON.stringify(t)).toContain('alice')
  })

  it('teams: one entry per team, members share the votes (T4.6)', () => {
    const s = createState(items)
    startWrite(s, 0, { a: 't1', b: 't1', c: 't2', d: 't2' })
    writeEntry(s, 'a', 'Gears are powered by vibes', 1)
    writeEntry(s, 'c', 'Chains are alive', 2)
    // Team rounds wait for every member (D60).
    expect(allWritten(s, ['a', 'b', 'c', 'd'])).toBe(false)
    writeEntry(s, 'b', 'Gears are powered by vibes', 3)
    writeEntry(s, 'd', 'Chains are alive', 4)
    expect(allWritten(s, ['a', 'b', 'c', 'd'])).toBe(true)
    startVote(s, createRng(9), 1000, 25_000)
    const vibes = byText(s, 'Gears are powered by vibes')!
    expect(ballotFor(s, 'b').some((b) => b.id === vibes.id)).toBe(false)
    vote(s, 'c', vibes.id, 1100)
    vote(s, 'd', vibes.id, 1100)
    const out = scoreItem(s, ['a', 'b', 'c', 'd'], 2000)
    const pts = Object.fromEntries(out.events.map((e) => [e.playerId, e.points]))
    expect(pts.a).toBe(2 * POINTS_PER_VOTE + POINTS_TOP_BONUS)
    expect(pts.b).toBe(2 * POINTS_PER_VOTE + POINTS_TOP_BONUS)
  })
})
