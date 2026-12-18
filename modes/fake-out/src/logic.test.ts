import { join } from 'node:path'
import { createRng } from '@afterparty/engine'
import { loadPack } from '@afterparty/pack-schema'
import { describe, expect, it } from 'vitest'
import {
  allChosen,
  allWritten,
  choose,
  createState,
  type FakeState,
  hideLie,
  MAX_OPTIONS,
  MIN_OPTIONS,
  optionsFor,
  POINTS_PER_FOOLED,
  POINTS_PER_FOOLED_AI,
  POINTS_TRUTH,
  privateView,
  publicView,
  revealMs,
  scoreItem,
  startChoose,
  startWrite,
  writeLie,
} from './logic.ts'

const pack = loadPack(join(import.meta.dirname, '../../../content/examples/bike-gears/pack'))
const items = pack.items.filter((i) => i.type === 'bluff')

function fresh(): FakeState {
  const s = createState(items)
  startWrite(s, 0)
  return s
}
const truthOf = (s: FakeState) => s.options?.find((o) => o.kind === 'truth')

describe('fake-out logic', () => {
  it('builds tasks from bluff items', () => {
    const s = fresh()
    expect(s.tasks.length).toBe(items.length)
    expect(s.tasks[0]?.prompt).toContain('____')
  })

  it('refuses lies that match the truth and replaces on re-submit', () => {
    const s = fresh()
    const task = s.tasks[0]!
    expect(writeLie(s, 'a', task.truth, 1)).toBe('tooClose')
    expect(writeLie(s, 'a', `  ${task.truth.toUpperCase()} `, 1)).toBe('tooClose')
    expect(writeLie(s, 'a', '   ', 1)).toBe('empty')
    expect(writeLie(s, 'a', 'seventeen', 1)).toBe('ok')
    expect(writeLie(s, 'a', 'eleven', 2)).toBe('ok')
    expect(s.lies.a?.text).toBe('eleven')
    expect(writeLie(s, 'b', 'x'.repeat(100), 3)).toBe('ok')
    expect(s.lies.b?.text.length).toBe(40)
  })

  it('merges identical lies, hides own lie from the chooser, scores per spec', () => {
    const s = fresh()
    writeLie(s, 'a', 'Seventeen', 1)
    writeLie(s, 'b', 'seventeen!', 2)
    writeLie(s, 'c', 'twelve', 3)
    expect(allWritten(s, ['a', 'b', 'c'])).toBe(true)
    startChoose(s, ['a', 'b', 'c', 'd'], createRng(1), 1000, 25_000)
    const opts = s.options!
    const merged = opts.find((o) => o.kind === 'lie' && o.authors.length === 2)
    expect(merged?.authors).toEqual(['a', 'b'])
    expect(opts.length).toBeGreaterThanOrEqual(MIN_OPTIONS)
    // d did not write: gets an AI decoy assigned.
    const dDecoy = opts.find((o) => o.assigned.includes('d'))
    expect(dDecoy?.kind).toBe('decoy')
    expect(optionsFor(s, 'a').some((o) => o.id === merged?.id)).toBe(false)
    expect(choose(s, 'a', merged!.id, 1100)).toBe(false)
    const twelve = opts.find((o) => o.text === 'twelve')!
    expect(choose(s, 'a', twelve.id, 2000)).toBe(true)
    expect(choose(s, 'a', truthOf(s)!.id, 2000)).toBe(false) // first choice is final
    expect(choose(s, 'b', truthOf(s)!.id, 3000)).toBe(true)
    expect(choose(s, 'c', merged!.id, 3000)).toBe(true)
    expect(choose(s, 'd', twelve.id, 3000)).toBe(true)
    expect(allChosen(s, ['a', 'b', 'c', 'd'])).toBe(true)
    const out = scoreItem(s, ['a', 'b', 'c', 'd'], 5000)
    const pts = Object.fromEntries(out.events.map((e) => [e.playerId, e.points]))
    expect(pts.a).toBe(POINTS_PER_FOOLED) // fooled c
    expect(pts.b).toBe(POINTS_TRUTH + POINTS_PER_FOOLED)
    expect(pts.c).toBe(2 * POINTS_PER_FOOLED) // fooled a and d
    expect(pts.d).toBeUndefined()
    expect(out.log.find((l) => l.playerId === 'b')?.correct).toBe(true)
    expect(out.log.find((l) => l.playerId === 'a')?.correct).toBe(false)
  })

  it('gives half points for a fooling AI decoy assigned to a silent player', () => {
    const s = fresh()
    writeLie(s, 'a', 'twelve', 1)
    startChoose(s, ['a', 'b'], createRng(2), 1000, 25_000)
    const bDecoy = s.options!.find((o) => o.assigned.includes('b'))!
    choose(s, 'a', bDecoy.id, 2000)
    const out = scoreItem(s, ['a', 'b'], 3000)
    expect(out.events.find((e) => e.playerId === 'b')?.points).toBe(POINTS_PER_FOOLED_AI)
    // b did not choose: logged as no answer.
    expect(out.log.find((l) => l.playerId === 'b')?.elapsedMs).toBeNull()
  })

  it('caps the option list and drops hidden (moderated) lies', () => {
    const s = fresh()
    const ids = Array.from({ length: 12 }, (_, i) => `p${i}`)
    ids.forEach((id, i) => {
      writeLie(s, id, `lie number ${i}`, i)
    })
    hideLie(s, 'p0')
    startChoose(s, ids, createRng(3), 1000, 25_000)
    expect(s.options!.length).toBe(MAX_OPTIONS)
    expect(s.options!.some((o) => o.text === 'lie number 0')).toBe(false)
    expect(truthOf(s)).toBeDefined()
    expect(revealMs(s)).toBeGreaterThan(0)
  })

  it('writing is closed once choose started', () => {
    const s = fresh()
    startChoose(s, ['a'], createRng(4), 1000, 25_000)
    expect(writeLie(s, 'a', 'late lie', 2000)).toBe('closed')
  })

  it('secret test: no truth or authors in the public view before reveal', () => {
    const s = fresh()
    const task = s.tasks[0]!
    writeLie(s, 'alice', 'my sneaky lie', 1)
    const write = JSON.stringify(publicView(s, 'write'))
    expect(write).not.toContain(task.truth)
    expect(write).not.toContain('my sneaky lie')
    expect(write).not.toContain('alice')
    startChoose(s, ['alice', 'bob'], createRng(5), 1000, 25_000)
    const chooseView = JSON.stringify(publicView(s, 'choose'))
    expect(chooseView).not.toContain('alice')
    expect(chooseView).not.toContain('"truth"')
    expect(chooseView).not.toContain('"kind"')
    expect(chooseView).not.toContain(task.explanation)
    // Private views never contain other players' authorship before reveal.
    expect(JSON.stringify(privateView(s, 'choose', 'bob'))).not.toContain('alice')
    scoreItem(s, ['alice', 'bob'], 2000)
    const reveal = publicView(s, 'reveal')
    expect(reveal?.reveal?.truthId).toBe(truthOf(s)?.id)
    expect(JSON.stringify(reveal)).toContain('alice')
  })

  it('private reveal reports points and fooled count', () => {
    const s = fresh()
    writeLie(s, 'a', 'twelve', 1)
    startChoose(s, ['a', 'b'], createRng(6), 1000, 25_000)
    const lie = s.options!.find((o) => o.authors.includes('a'))!
    choose(s, 'b', lie.id, 1500)
    scoreItem(s, ['a', 'b'], 2000)
    expect(privateView(s, 'reveal', 'a').result).toEqual({
      points: POINTS_PER_FOOLED,
      pickedTruth: false,
      fooled: 1,
    })
  })

  it('teams: one lie per team, last edit wins, members score together (T4.6)', () => {
    const s = createState(items)
    const teams = { a: 't1', b: 't1', c: 't2', d: 't2' }
    startWrite(s, 0, teams)
    writeLie(s, 'a', 'first draft', 1)
    writeLie(s, 'b', 'better lie', 2)
    expect(Object.keys(s.lies)).toEqual(['t1'])
    expect(privateView(s, 'write', 'a').myLie).toBe('better lie')
    expect(allWritten(s, ['a', 'b'])).toBe(true)
    // Team rounds wait for every member: c's teammate d has not written.
    writeLie(s, 'c', 'team two lie', 3)
    expect(allWritten(s, ['a', 'b', 'c', 'd'])).toBe(false)
    startChoose(s, ['a', 'b', 'c', 'd'], createRng(7), 1000, 25_000)
    const lie = s.options!.find((o) => o.text === 'better lie')!
    expect(optionsFor(s, 'a').some((o) => o.id === lie.id)).toBe(false)
    expect(choose(s, 'c', lie.id, 1500)).toBe(true)
    const out = scoreItem(s, ['a', 'b', 'c', 'd'], 2000)
    const pts = Object.fromEntries(out.events.map((e) => [e.playerId, e.points]))
    expect(pts.a).toBe(POINTS_PER_FOOLED)
    expect(pts.b).toBe(POINTS_PER_FOOLED)
    const reveal = publicView(s, 'reveal')?.reveal?.options.find((o) => o.id === lie.id)
    expect(reveal?.authors).toEqual(['a', 'b'])
  })
})
