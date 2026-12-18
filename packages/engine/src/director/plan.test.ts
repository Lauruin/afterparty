import { fileURLToPath } from 'node:url'
import { type Item, type ItemType, loadPack, type PackRuntime } from '@afterparty/pack-schema'
import { describe, expect, it } from 'vitest'
import { MODE_CATALOGUE } from './catalogue.ts'
import { plan, rerollRound } from './plan.ts'
import type { DirectedRound, DirectorSetup, PlanInput } from './types.ts'

const REAL = loadPack(
  fileURLToPath(new URL('../../../../content/examples/bike-gears/pack', import.meta.url)),
)
const ALL = new Set(MODE_CATALOGUE.map((m) => m.id))
const BY_ID = new Map(MODE_CATALOGUE.map((m) => [m.id, m]))

/** Synthetic pack: `counts` items per type, spread over 5 concepts, difficulties cycling 1..3. */
function synthetic(
  counts: Partial<Record<ItemType, number>>,
  avoid: string[] = [],
  importance: Record<string, 1 | 2 | 3> = {},
): PackRuntime {
  const items: Item[] = []
  for (const [type, n] of Object.entries(counts)) {
    for (let i = 0; i < (n ?? 0); i++) {
      items.push({
        id: `${type}-${i}`,
        type,
        conceptIds: [`c-${i % 5}`],
        difficulty: ((i % 3) + 1) as 1 | 2 | 3,
        slideRefs: [1 + (i % 4)],
        ...(['label', 'spotError', 'puzzle'].includes(type) ? { slide: 1 + (i % 4) } : {}),
      } as unknown as Item)
    }
  }
  return {
    dir: '/x',
    slug: 'synthetic',
    items,
    pack: {
      concepts: [0, 1, 2, 3, 4].map((i) => ({
        id: `c-${i}`,
        name: `Concept ${i}`,
        summary: '',
        importance: importance[`c-${i}`] ?? 2,
        slides: [1],
      })),
      slides: [1, 2, 3, 4].map((index) => ({ index, title: `Slide ${index}` })),
      directorHints: {
        suggestedArc: [],
        avoidModes: avoid.map((modeId) => ({ modeId, reason: 'x' })),
      },
    },
  } as unknown as PackRuntime
}

const RICH: Partial<Record<ItemType, number>> = {
  mcq: 40,
  truefalse: 15,
  oddOneOut: 6,
  label: 3,
  ordering: 3,
  spotError: 5,
  puzzle: 3,
  bluff: 12,
  misconception: 8,
  term: 20,
  matching: 4,
  opinion: 4,
}

function input(
  pack: PackRuntime,
  playerCount: number,
  setup: DirectorSetup,
  extra: Partial<PlanInput> = {},
): PlanInput {
  return { pack, modes: MODE_CATALOGUE, playerCount, setup, seed: 7, ...extra }
}

const total = (rounds: DirectedRound[]) => rounds.reduce((s, r) => s + r.estimatedSeconds, 0)

function checkInvariants(inp: PlanInput, rounds: DirectedRound[], warnings: string[]) {
  const budget = (inp.setup.durationMin ?? 12) * 60 - 60
  const ids = rounds.flatMap((r) => r.itemIds)
  expect(new Set(ids).size).toBe(ids.length)
  const t = total(rounds)
  const within = t >= budget * 0.75 && t <= budget * 1.25
  expect(within || warnings.some((w) => w.startsWith('director.warning.'))).toBe(true)
  const counts = new Map<string, number>()
  rounds.forEach((r, i) => {
    const m = BY_ID.get(r.modeId)
    if (!m) throw new Error(`unknown mode ${r.modeId}`)
    expect(inp.playerCount).toBeGreaterThanOrEqual(m.minPlayers)
    if (inp.playerCount > m.maxPlayers) {
      expect(r.teams).toBe(true)
      expect(m.teamsAbove).toBeDefined()
    }
    if (m.teamsAbove !== undefined && inp.playerCount > m.teamsAbove) expect(r.teams).toBe(true)
    if (m.teamsAbove === undefined || inp.playerCount <= m.teamsAbove) expect(r.teams).toBe(false)
    expect(r.itemIds.length).toBeGreaterThanOrEqual(m.minItems)
    expect(r.itemIds.length).toBeLessThanOrEqual(m.maxItems)
    expect(r.estimatedSeconds).toBe(
      Math.round(m.overheadSeconds + r.itemIds.length * (m.secondsPerItem * m.timeFactor)),
    )
    counts.set(r.modeId, (counts.get(r.modeId) ?? 0) + 1)
    if (i > 0) expect(rounds[i - 1]?.modeId).not.toBe(r.modeId)
    expect(r.reason.key.startsWith('director.reason.')).toBe(true)
  })
  for (const [id, c] of counts) expect(c).toBeLessThanOrEqual(id === 'pop-quiz' ? 3 : 2)
}

const PLAYERS = [1, 3, 12, 40, 120]
const DURATIONS = [6, 12, 20]

describe('director: full catalogue on the example pack', () => {
  for (const players of PLAYERS) {
    for (const durationMin of DURATIONS) {
      it(`${players} players, ${durationMin} min`, () => {
        const inp = input(REAL, players, { kind: 'auto', durationMin }, { implementedModes: ALL })
        const a = plan(inp)
        const b = plan(inp)
        expect(b).toEqual(a)
        expect(a.rounds.length).toBeGreaterThan(0)
        checkInvariants(inp, a.rounds, a.warnings)
        // Items belong to the mode's item types and exist in the pack.
        for (const r of a.rounds) {
          const m = BY_ID.get(r.modeId)
          for (const id of r.itemIds) {
            const it = REAL.items.find((i) => i.id === id)
            expect(m?.itemTypes).toContain(it?.type)
          }
        }
      })
    }
  }

  it('a different seed can change the plan', () => {
    const plans = [1, 2, 3, 4, 5].map((seed) =>
      JSON.stringify(
        plan(input(REAL, 12, { kind: 'auto', durationMin: 12 }, { seed, implementedModes: ALL })),
      ),
    )
    expect(new Set(plans).size).toBeGreaterThan(1)
  })

  it('prints sample plans', () => {
    const lines: string[] = []
    for (const [players, durationMin] of [
      [12, 12],
      [40, 20],
      [3, 6],
    ] as const) {
      const r = plan(input(REAL, players, { kind: 'auto', durationMin }, { implementedModes: ALL }))
      lines.push(`\n== bike-gears, ${players} players, ${durationMin} min (all modes) ==`)
      lines.push('#  mode                 items  est.s  teams  reason')
      r.rounds.forEach((x, i) => {
        lines.push(
          `${i + 1}  ${x.modeId.padEnd(20)} ${String(x.itemIds.length).padStart(5)}  ${String(x.estimatedSeconds).padStart(5)}  ${String(x.teams).padEnd(5)}  ${x.reason.key} ${JSON.stringify(x.reason.params)}`,
        )
      })
      lines.push(
        `total ${total(r.rounds)}s, budget ${durationMin * 60 - 60}s, warnings: ${r.warnings.join(', ') || '-'}`,
      )
    }
    const real = plan(input(REAL, 12, { kind: 'auto', durationMin: 12 }))
    lines.push('\n== bike-gears, 12 players, 12 min (only implemented modes) ==')
    for (const x of real.rounds)
      lines.push(`${x.modeId} items=${x.itemIds.length} est=${x.estimatedSeconds}s ${x.reason.key}`)
    lines.push(`warnings: ${real.warnings.join(', ') || '-'}`)
    console.info(lines.join('\n'))
    expect(lines.length).toBeGreaterThan(5)
  })
})

describe('director: implemented flags (default)', () => {
  for (const players of PLAYERS) {
    for (const durationMin of DURATIONS) {
      it(`only implemented modes (M1–M4 so far) at ${players} players, ${durationMin} min`, () => {
        const inp = input(REAL, players, { kind: 'auto', durationMin })
        const r = plan(inp)
        const implemented = [
          'pop-quiz',
          'fork-in-the-road',
          'boss-battle',
          'label-it',
          'put-in-order',
          'spot-the-mistake',
          'piece-together',
          'fake-out',
          'sketch-it',
          'where-do-you-stand',
          'match-up',
          'dont-say-it',
          'confidently-wrong',
        ]
        expect(r.rounds.length).toBeGreaterThan(0)
        for (const x of r.rounds) expect(implemented).toContain(x.modeId)
        // T2.4: the finale prefers boss-battle (short sessions may not fit its 6 items)
        if (durationMin >= 12) expect(r.rounds.at(-1)?.modeId).toBe('boss-battle')
        // T3.6: the slide slot is filled with a slide mode
        const slide = r.rounds.find((x) => x.slot === 'slide')
        if (durationMin >= 12) {
          expect(['label-it', 'spot-the-mistake', 'put-in-order']).toContain(slide?.modeId)
        }
        if (players < 2) {
          for (const x of r.rounds)
            expect(['fork-in-the-road', 'piece-together']).not.toContain(x.modeId)
        }
        if (players > 20) {
          // piece-together needs teams above 20 (not built yet: teams are M4)
          for (const x of r.rounds) if (x.modeId === 'piece-together') expect(x.teams).toBe(true)
        }
        const ids = r.rounds.flatMap((x) => x.itemIds)
        expect(new Set(ids).size).toBe(ids.length)
        expect(r.rounds[0]?.slot).toBe('opener')
      })
    }
  }

  it('opener uses 4 to 5 easy-to-medium items, ordered easy to hard', () => {
    const r = plan(input(REAL, 12, { kind: 'auto' }))
    const opener = r.rounds[0]
    expect(opener?.itemIds.length).toBeGreaterThanOrEqual(4)
    expect(opener?.itemIds.length).toBeLessThanOrEqual(5)
    for (const r2 of r.rounds) {
      const d = r2.itemIds.map((id) => REAL.items.find((i) => i.id === id)?.difficulty ?? 0)
      expect([...d].sort((a, b) => a - b)).toEqual(d)
    }
    expect(
      opener?.itemIds.every((id) => (REAL.items.find((i) => i.id === id)?.difficulty ?? 9) <= 2),
    ).toBe(true)
  })

  it('implementedModes option overrides the flags', () => {
    const r = plan(
      input(
        REAL,
        12,
        { kind: 'auto' },
        { implementedModes: new Set(['pop-quiz', 'fork-in-the-road']) },
      ),
    )
    const ids = new Set(r.rounds.map((x) => x.modeId))
    expect(ids.has('fork-in-the-road')).toBe(true)
    expect([...ids].every((i) => i === 'pop-quiz' || i === 'fork-in-the-road')).toBe(true)
  })

  it('no implemented mode gives no rounds and a warning', () => {
    const r = plan(input(REAL, 12, { kind: 'auto' }, { implementedModes: new Set() }))
    expect(r.rounds).toEqual([])
    expect(r.warnings).toContain('director.warning.noRounds')
  })
})

describe('director: eligibility and arcs', () => {
  it('drops slots without an eligible mode (pack with only mcq)', () => {
    const pack = synthetic({ mcq: 30 })
    const inp = input(pack, 8, { kind: 'auto', durationMin: 20 }, { implementedModes: ALL })
    const r = plan(inp)
    const modes = new Set(r.rounds.map((x) => x.modeId))
    expect(
      [...modes].every((m) => ['pop-quiz', 'fork-in-the-road', 'boss-battle'].includes(m)),
    ).toBe(true)
    expect(r.warnings.some((w) => w.startsWith('director.warning.slotDropped:'))).toBe(true)
    checkInvariants(inp, r.rounds, r.warnings)
    expect(r.rounds.length).toBeGreaterThanOrEqual(2)
  })

  it('respects minPlayers (1 player: no fork/fake-out/etc.)', () => {
    const r = plan(
      input(synthetic(RICH), 1, { kind: 'auto', durationMin: 20 }, { implementedModes: ALL }),
    )
    for (const x of r.rounds) expect(BY_ID.get(x.modeId)?.minPlayers).toBe(1)
  })

  it('flags teams when above teamsAbove and rules out modes with teams off', () => {
    const inp = input(
      synthetic(RICH),
      40,
      { kind: 'auto', durationMin: 20 },
      { implementedModes: ALL },
    )
    const r = plan(inp)
    expect(
      r.rounds.some(
        (x) =>
          x.modeId === 'piece-together' ||
          x.modeId === 'fake-out' ||
          x.modeId === 'confidently-wrong',
      ),
    ).toBe(true)
    for (const x of r.rounds) {
      if (['piece-together', 'fake-out', 'confidently-wrong'].includes(x.modeId))
        expect(x.teams).toBe(true)
      else expect(x.teams).toBe(false)
    }
    const off = plan({ ...inp, setup: { kind: 'auto', durationMin: 20, teams: 'off' } })
    for (const x of off.rounds) {
      expect(['piece-together', 'fake-out', 'confidently-wrong']).not.toContain(x.modeId)
      expect(x.teams).toBe(false)
    }
    const on = plan({ ...inp, setup: { kind: 'auto', durationMin: 6, teams: 'on' } })
    for (const x of on.rounds) expect(x.teams).toBe(true)
  })

  it('honours disabledModes and directorHints.avoidModes', () => {
    const pack = synthetic(RICH, ['label-it'])
    const r = plan(
      input(
        pack,
        8,
        { kind: 'auto', durationMin: 20, disabledModes: ['spot-the-mistake'] },
        { implementedModes: ALL },
      ),
    )
    const ids = r.rounds.map((x) => x.modeId)
    expect(ids).not.toContain('label-it')
    expect(ids).not.toContain('spot-the-mistake')
    expect(ids).toContain('put-in-order')
  })

  it('arc templates by duration', () => {
    const pack = synthetic(RICH)
    const slots = (d: number, setup: Partial<DirectorSetup> = {}) =>
      plan(
        input(pack, 8, { kind: 'auto', durationMin: d, ...setup }, { implementedModes: ALL }),
      ).rounds.map((r) => r.slot)
    expect(slots(6)).toEqual(['opener', 'main', 'finale'])
    expect(slots(12)).toEqual(['opener', 'slide', 'social', 'speed', 'finale'])
    expect(slots(20)).toEqual([
      'opener',
      'slide',
      'social',
      'speed',
      'breather',
      'creative',
      'slide',
      'finale',
    ])
    const long = slots(40)
    expect(long.length).toBeGreaterThan(8)
    expect(long[long.length - 1]).toBe('finale')
    expect(long.filter((s) => s === 'main').length).toBe(3)
  })

  it('vibe adjusts slots and energy', () => {
    const pack = synthetic(RICH)
    const run = (vibe: 'chill' | 'competitive' | 'creative') =>
      plan(input(pack, 8, { kind: 'guided', durationMin: 20, vibe }, { implementedModes: ALL }))
    const chill = run('chill')
    expect(chill.rounds.some((r) => r.slot === 'speed')).toBe(false)
    for (const r of chill.rounds)
      if (r.slot !== 'finale') expect(BY_ID.get(r.modeId)?.energy).toBeLessThanOrEqual(2)
    expect(run('competitive').rounds.some((r) => r.slot === 'creative')).toBe(false)
    const cre = run('creative')
    expect(cre.rounds.some((r) => r.slot === 'speed')).toBe(false)
    expect(cre.rounds.filter((r) => r.slot === 'creative').length).toBe(2)
  })

  it('finale uses the hardest items', () => {
    const r = plan(
      input(synthetic(RICH), 8, { kind: 'auto', durationMin: 12 }, { implementedModes: ALL }),
    )
    const fin = r.rounds[r.rounds.length - 1]
    expect(fin?.slot).toBe('finale')
    const pack = synthetic(RICH)
    const diffs =
      fin?.itemIds.map((id) => pack.items.find((i) => i.id === id)?.difficulty ?? 0) ?? []
    expect(Math.min(...diffs)).toBe(3)
  })

  it('warns when the pack is too small for the budget', () => {
    const pack = synthetic({ mcq: 4 })
    const r = plan(input(pack, 8, { kind: 'auto', durationMin: 20 }, { implementedModes: ALL }))
    expect(r.warnings.some((w) => w.startsWith('director.warning.underBudget'))).toBe(true)
  })

  it('drops rounds when shared item pools run out', () => {
    const pack = synthetic({ mcq: 6 })
    const r = plan(input(pack, 8, { kind: 'auto', durationMin: 12 }, { implementedModes: ALL }))
    const ids = r.rounds.flatMap((x) => x.itemIds)
    expect(new Set(ids).size).toBe(ids.length)
    expect(r.warnings.some((w) => w.startsWith('director.warning.notEnoughItems'))).toBe(true)
  })
})

describe('director: item allocation', () => {
  it('guided focus concepts get more items', () => {
    const pack = synthetic({ mcq: 40, truefalse: 20, oddOneOut: 6 }, [], {
      'c-0': 1,
      'c-1': 1,
      'c-2': 1,
      'c-3': 1,
      'c-4': 1,
    })
    const count = (focus: string[]) => {
      const r = plan(
        input(
          pack,
          8,
          { kind: 'guided', durationMin: 6, focusConceptIds: focus },
          { implementedModes: new Set(['pop-quiz', 'fork-in-the-road', 'boss-battle']) },
        ),
      )
      const ids = new Set(r.rounds.flatMap((x) => x.itemIds))
      return pack.items.filter((i) => ids.has(i.id) && i.conceptIds.includes('c-3')).length
    }
    // With equal importance and total items below the pool, focus doubles the target share.
    expect(count(['c-3'])).toBeGreaterThanOrEqual(count([]))
    const tight = synthetic({ mcq: 40 }, [], { 'c-0': 1, 'c-1': 1, 'c-2': 1, 'c-3': 1, 'c-4': 1 })
    const run = (focus: string[]) => {
      const r = plan(
        input(
          tight,
          8,
          { kind: 'guided', durationMin: 6, focusConceptIds: focus },
          { implementedModes: new Set(['pop-quiz']) },
        ),
      )
      return r.rounds
        .flatMap((x) => x.itemIds)
        .filter((id) => tight.items.find((i) => i.id === id)?.conceptIds[0] === 'c-3').length
    }
    expect(run(['c-3'])).toBeGreaterThanOrEqual(run([]))
  })

  it('covers the important concepts first (importance 3 beats importance 1)', () => {
    const pack = synthetic({ mcq: 40 }, [], { 'c-0': 3, 'c-1': 1, 'c-2': 1, 'c-3': 1, 'c-4': 1 })
    const r = plan(
      input(
        pack,
        8,
        { kind: 'auto', durationMin: 12 },
        { implementedModes: new Set(['pop-quiz']) },
      ),
    )
    const ids = r.rounds.flatMap((x) => x.itemIds)
    const per = (c: string) =>
      ids.filter((id) => pack.items.find((i) => i.id === id)?.conceptIds[0] === c).length
    expect(per('c-0')).toBeGreaterThanOrEqual(per('c-1'))
  })

  it('reasons carry i18n keys with params', () => {
    const r = plan(
      input(synthetic(RICH), 8, { kind: 'auto', durationMin: 12 }, { implementedModes: ALL }),
    )
    const opener = r.rounds[0]
    expect(opener?.reason.key).toBe('director.reason.opener')
    expect(opener?.reason.params.n).toBe(opener?.itemIds.length)
    expect(String(opener?.reason.params.conceptNames)).toContain('Concept')
    const slide = r.rounds.find((x) => x.slot === 'slide')
    expect(slide?.reason.key).toBe('director.reason.slide')
    expect(String(slide?.reason.params.slideTitle)).toMatch(/^Slide \d$/)
  })

  it('falls back to a slide number when the slide has no title', () => {
    const pack = synthetic(RICH)
    pack.pack.slides.length = 0
    const r = plan(input(pack, 8, { kind: 'auto', durationMin: 12 }, { implementedModes: ALL }))
    const slide = r.rounds.find((x) => x.slot === 'slide')
    expect(String(slide?.reason.params.slideTitle)).toMatch(/^#\d$/)
  })
})

describe('director: manual mode', () => {
  const impl = { implementedModes: ALL }
  it('takes rounds as given and fills missing items', () => {
    const pack = synthetic(RICH)
    const r = plan(
      input(
        pack,
        8,
        {
          kind: 'manual',
          durationMin: 12,
          manualRounds: [
            { modeId: 'pop-quiz', itemIds: ['mcq-1', 'mcq-2', 'mcq-3', 'mcq-4'] },
            { modeId: 'fake-out' },
            { modeId: 'pop-quiz' },
          ],
        },
        impl,
      ),
    )
    expect(r.rounds.map((x) => x.modeId)).toEqual(['pop-quiz', 'fake-out', 'pop-quiz'])
    expect(r.rounds[0]?.itemIds).toEqual(['mcq-1', 'mcq-2', 'mcq-3', 'mcq-4'])
    expect(r.rounds[1]?.itemIds.length).toBeGreaterThanOrEqual(3)
    const all = r.rounds.flatMap((x) => x.itemIds)
    expect(new Set(all).size).toBe(all.length)
    expect(r.rounds[0]?.reason.key).toBe('director.reason.manual')
  })

  it('turns violations into warnings, not changes', () => {
    const pack = synthetic({ mcq: 10, bluff: 3 })
    const r = plan(
      input(
        pack,
        2,
        {
          kind: 'manual',
          durationMin: 6,
          disabledModes: ['boss-battle'],
          manualRounds: [
            { modeId: 'nope' },
            { modeId: 'fake-out', itemIds: ['bluff-0'] },
            { modeId: 'fake-out', itemIds: ['bluff-0', 'ghost', 'mcq-1'] },
            { modeId: 'fake-out' },
            { modeId: 'boss-battle' },
            { modeId: 'sketch-it' },
            { modeId: 'pop-quiz' },
            { modeId: 'pop-quiz' },
          ],
        },
        { implementedModes: new Set(['pop-quiz', 'fake-out', 'boss-battle']) },
      ),
    )
    const w = r.warnings.join('\n')
    for (const key of [
      'unknownMode:nope',
      'tooFewPlayers:fake-out',
      'sameModeTwice:fake-out',
      'tooManyRounds:fake-out',
      'itemReused:bluff-0',
      'unknownItem:ghost',
      'wrongItemType:mcq-1',
      'disabledMode:boss-battle',
      'notImplemented:sketch-it',
      'tooFewItems:fake-out',
      'sameModeTwice:pop-quiz',
    ])
      expect(w).toContain(key)
    expect(r.rounds.map((x) => x.modeId)).toContain('sketch-it')
  })

  it('warns for too many players without teams, too many items and over budget', () => {
    const pack = synthetic({ mcq: 40, label: 2 })
    const r = plan(
      input(
        pack,
        30,
        {
          kind: 'manual',
          durationMin: 6,
          teams: 'off',
          manualRounds: [
            { modeId: 'piece-together' },
            { modeId: 'pop-quiz', itemIds: Array.from({ length: 14 }, (_, i) => `mcq-${i}`) },
          ],
        },
        impl,
      ),
    )
    expect(r.warnings.join('\n')).toContain('tooManyPlayers:piece-together')
    expect(r.warnings.join('\n')).toContain('tooManyItems:pop-quiz')
    expect(r.warnings.some((w) => w.startsWith('director.warning.overBudget'))).toBe(true)
  })

  it('empty manual plan warns', () => {
    const r = plan(input(synthetic(RICH), 8, { kind: 'manual' }, impl))
    expect(r.rounds).toEqual([])
    expect(r.warnings).toContain('director.warning.noRounds')
  })
})

describe('rerollRound', () => {
  const pack = synthetic(RICH)
  const inp = input(pack, 8, { kind: 'auto', durationMin: 20 }, { implementedModes: ALL })
  const base = plan(inp)

  it('replaces one round with another mode, keeping the rest', () => {
    const r = rerollRound(inp, base, 2)
    expect(r.rounds[2]?.modeId).not.toBe(base.rounds[2]?.modeId)
    r.rounds.forEach((x, i) => {
      if (i !== 2) expect(x).toEqual(base.rounds[i])
      if (i > 0) expect(r.rounds[i - 1]?.modeId).not.toBe(x.modeId)
    })
    const ids = r.rounds.flatMap((x) => x.itemIds)
    expect(new Set(ids).size).toBe(ids.length)
    expect(rerollRound(inp, base, 2)).toEqual(r)
  })

  it('different nonces can give different alternatives', () => {
    const modes = new Set(
      [1, 2, 3, 4, 5, 6, 7, 8].map((n) => rerollRound(inp, base, 3, n).rounds[3]?.modeId),
    )
    expect(modes.size).toBeGreaterThan(1)
  })

  it('works on a manual round (falls back to any eligible mode)', () => {
    const m = plan(
      input(
        pack,
        8,
        { kind: 'manual', manualRounds: [{ modeId: 'pop-quiz' }, { modeId: 'fake-out' }] },
        { implementedModes: ALL },
      ),
    )
    const r = rerollRound(inp, m, 1)
    expect(r.rounds[1]?.modeId).not.toBe('fake-out')
    expect(r.rounds[1]?.modeId).not.toBe('pop-quiz')
  })

  it('reports out of range and no alternative', () => {
    expect(rerollRound(inp, base, 99).warnings).toContain('director.warning.noSuchRound')
    const only = input(
      synthetic({ mcq: 30 }),
      8,
      { kind: 'auto', durationMin: 6 },
      { implementedModes: new Set(['pop-quiz']) },
    )
    const p = plan(only)
    const r = rerollRound(only, p, 0)
    expect(r.rounds).toEqual(p.rounds)
    expect(r.warnings).toContain('director.warning.noAlternative')
  })
})

describe('director: fork-in-the-road shortcuts (T2.4)', () => {
  it('reserves difficulty-3 items for every 3rd fork', () => {
    const r = plan(
      input(REAL, 12, { kind: 'manual', manualRounds: [{ modeId: 'fork-in-the-road' }] }),
    )
    const fork = r.rounds[0]
    expect(fork?.modeId).toBe('fork-in-the-road')
    const hard = (fork?.itemIds ?? []).filter(
      (id) => REAL.items.find((i) => i.id === id)?.difficulty === 3,
    )
    expect(hard.length).toBeGreaterThanOrEqual(Math.floor((fork?.itemIds.length ?? 0) / 3))
  })
})

describe('director: fewer plain multiple-choice rounds (D48)', () => {
  it('plays pop-quiz at most once in Auto', () => {
    const pack = synthetic(RICH)
    for (const durationMin of [12, 20, 30]) {
      const r = plan(input(pack, 12, { kind: 'auto', durationMin }, { implementedModes: ALL }))
      expect(r.rounds.filter((x) => x.modeId === 'pop-quiz').length).toBeLessThanOrEqual(1)
    }
  })
})

describe('director: slide filter (D50)', () => {
  it('only uses items that refer to the chosen slides', () => {
    const pack = synthetic(RICH)
    const slides = [...new Set(pack.items.flatMap((i) => i.slideRefs))].slice(0, 3)
    const r = plan(
      input(pack, 8, { kind: 'auto', durationMin: 12, slides }, { implementedModes: ALL }),
    )
    const byId = new Map(pack.items.map((i) => [i.id, i]))
    const used = r.rounds.flatMap((x) => x.itemIds)
    expect(used.length).toBeGreaterThan(0)
    for (const id of used)
      expect(byId.get(id)?.slideRefs.some((s) => slides.includes(s))).toBe(true)
  })
})

describe('director: M4 modes (T4.7)', () => {
  it('plans player-written modes with teams above their cap', () => {
    const pack = synthetic(RICH)
    const at = (players: number) =>
      plan(
        input(
          pack,
          players,
          {
            kind: 'manual',
            manualRounds: [{ modeId: 'fake-out' }, { modeId: 'confidently-wrong' }],
          },
          { implementedModes: ALL },
        ),
      ).rounds
    for (const r of at(6)) expect(r.teams).toBe(false)
    for (const r of at(30)) expect(r.teams).toBe(true)
  })
  it('auto plans include a social or creative round for a mid-size group', () => {
    const r = plan(
      input(synthetic(RICH), 8, { kind: 'auto', durationMin: 20 }, { implementedModes: ALL }),
    )
    expect(
      r.rounds.some((x) =>
        ['fake-out', 'confidently-wrong', 'dont-say-it', 'sketch-it'].includes(x.modeId),
      ),
    ).toBe(true)
  })
})
