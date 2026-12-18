import type { Item, ItemType, PackRuntime } from '@afterparty/pack-schema'
import { createRng, type Rng } from '../rng.ts'
import { implementedIds } from './catalogue.ts'
import type {
  ArcSlot,
  DirectedRound,
  DirectorMode,
  DirectorSetup,
  PlanInput,
  PlanReason,
  PlanResult,
} from './types.ts'

/** Session Director (docs/architecture.md §8): pure, deterministic for a given seed. */

const DEFAULT_DURATION_MIN = 12
const OPENER_WEIGHT = 0.15
const FINALE_WEIGHT = 0.25
const OPENER_MAX_ITEMS = 5
const FINALE_RESERVE_MAX = 6
const BUDGET_TOLERANCE = 0.25

type PrefSlot = Exclude<ArcSlot, 'main' | 'manual'>

const SLOT_PREFS: Record<PrefSlot, readonly string[]> = {
  opener: ['pop-quiz'],
  slide: ['label-it', 'spot-the-mistake', 'put-in-order'],
  social: ['fake-out', 'confidently-wrong', 'dont-say-it'],
  creative: ['sketch-it', 'dont-say-it', 'confidently-wrong'],
  speed: ['fork-in-the-road', 'match-up', 'pop-quiz'],
  breather: ['piece-together', 'where-do-you-stand'],
  finale: ['boss-battle', 'fork-in-the-road', 'pop-quiz'],
}

/** Slot lists per duration (§8.3). `social/creative` alternates, starting with social. */
function arcTemplate(durationMin: number): ArcSlot[] {
  if (durationMin <= 8) return ['opener', 'main', 'finale']
  if (durationMin <= 15) return ['opener', 'slide', 'social', 'speed', 'finale']
  const long: ArcSlot[] = [
    'opener',
    'slide',
    'social',
    'speed',
    'breather',
    'creative',
    'slide',
    'finale',
  ]
  if (durationMin <= 25) return long
  const repeats = Math.ceil((durationMin - 25) / 5)
  return [...long.slice(0, -1), ...Array<ArcSlot>(repeats).fill('main'), 'finale']
}

function applyVibe(slots: ArcSlot[], vibe: DirectorSetup['vibe']): ArcSlot[] {
  if (vibe === 'chill') return slots.map((s) => (s === 'speed' ? 'breather' : s))
  if (vibe === 'competitive') return slots.map((s) => (s === 'creative' ? 'speed' : s))
  if (vibe === 'creative') return slots.map((s) => (s === 'speed' ? 'creative' : s))
  return slots
}

type Ctx = {
  pack: PackRuntime
  modes: Map<string, DirectorMode>
  eligible: DirectorMode[]
  teamsSetting: 'auto' | 'on' | 'off'
  playerCount: number
  vibe: DirectorSetup['vibe']
  focus: Set<string>
  arcIndex: Map<string, number>
  itemRand: Map<string, number>
  rng: Rng
  warnings: string[]
}

/**
 * Plain multiple choice is the least interesting format (user feedback, D48): pop-quiz plays at
 * most once in Auto, and in free (`main`) slots the multiple-choice skins rank behind every other
 * mode. Manual plans are not affected.
 */
function modeCap(id: string, slot?: ArcSlot): number {
  if (slot === 'manual') return id === 'pop-quiz' ? 3 : 2
  return id === 'pop-quiz' ? 1 : 2
}
/** Seconds per item including the mode's extra answer time (D49). */
function spiOf(m: DirectorMode): number {
  return m.secondsPerItem * (m.timeFactor ?? 1)
}

const MCQ_PENALTY: Readonly<Record<string, number>> = {
  'pop-quiz': 2,
  'fork-in-the-road': 1,
  'boss-battle': 1,
}

function itemsOfTypes(pack: PackRuntime, types: readonly ItemType[]): Item[] {
  return pack.items.filter((i) => types.includes(i.type))
}

function needsTeams(mode: DirectorMode, ctx: Pick<Ctx, 'teamsSetting' | 'playerCount'>): boolean {
  if (ctx.teamsSetting === 'on') return true
  if (ctx.playerCount > mode.maxPlayers) return true
  if (ctx.teamsSetting === 'off') return false
  return mode.teamsAbove !== undefined && ctx.playerCount > mode.teamsAbove
}

/** Hard eligibility rules of §8.1 (everything except the item count, handled by the caller). */
function playerFit(mode: DirectorMode, playerCount: number, teams: 'auto' | 'on' | 'off'): boolean {
  if (playerCount < mode.minPlayers) return false
  if (playerCount <= mode.maxPlayers) return true
  return mode.teamsAbove !== undefined && teams !== 'off'
}

function buildCtx(input: PlanInput, warnings: string[]): Ctx {
  const { pack, setup } = input
  const implemented = input.implementedModes ?? implementedIds(input.modes)
  const disabled = new Set(setup.disabledModes ?? [])
  const avoided = new Set((pack.pack.directorHints.avoidModes ?? []).map((m) => m.modeId))
  const teams = setup.teams ?? 'auto'
  const eligible = input.modes.filter(
    (m) =>
      !disabled.has(m.id) &&
      !avoided.has(m.id) &&
      implemented.has(m.id) &&
      playerFit(m, input.playerCount, teams) &&
      itemsOfTypes(pack, m.itemTypes).length >= m.minItems,
  )
  const rng = createRng(input.seed)
  const itemBase = rng.fork('items')
  const itemRand = new Map<string, number>()
  for (const i of pack.items) itemRand.set(i.id, itemBase.fork(i.id).next())
  const arcIndex = new Map<string, number>()
  pack.pack.directorHints.suggestedArc.forEach((a, idx) => {
    if (!arcIndex.has(a.modeId)) arcIndex.set(a.modeId, idx)
  })
  return {
    pack,
    modes: new Map(input.modes.map((m) => [m.id, m])),
    eligible,
    teamsSetting: teams,
    playerCount: input.playerCount,
    vibe: setup.kind === 'manual' ? undefined : setup.vibe,
    focus: new Set(setup.focusConceptIds ?? []),
    arcIndex,
    itemRand,
    rng: rng.fork('modes'),
    warnings,
  }
}

// ---------------------------------------------------------------- mode choice (§8.3)

type Neighbours = {
  prev?: string
  next?: string
  /** How often each mode is already used in the rest of the plan. */
  counts: Map<string, number>
  categories: Set<string>
}

function neighboursOf(modeIds: string[], ctx: Ctx, skip?: number): Neighbours {
  const counts = new Map<string, number>()
  const categories = new Set<string>()
  modeIds.forEach((id, idx) => {
    if (idx === skip) return
    counts.set(id, (counts.get(id) ?? 0) + 1)
    const m = ctx.modes.get(id)
    if (m) categories.add(m.category)
  })
  if (skip === undefined) return { prev: modeIds[modeIds.length - 1], counts, categories }
  return { prev: modeIds[skip - 1], next: modeIds[skip + 1], counts, categories }
}

function chooseMode(
  slot: ArcSlot,
  ctx: Ctx,
  nb: Neighbours,
  rng: Rng,
  accept: (m: DirectorMode) => boolean = () => true,
  /** Reroll: ignore the preference order and pick randomly among the candidates. */
  shuffle = false,
): DirectorMode | null {
  const prefs = slot === 'main' || slot === 'manual' ? null : SLOT_PREFS[slot]
  const varietyImpossible = ctx.eligible.length <= 1
  const candidates = ctx.eligible.filter((m) => {
    if (prefs && !prefs.includes(m.id)) return false
    if (ctx.vibe === 'chill' && slot !== 'finale' && m.energy > 2) return false
    // A reroll is an explicit request for something else, so it uses the manual caps.
    if ((nb.counts.get(m.id) ?? 0) >= modeCap(m.id, shuffle ? 'manual' : slot)) return false
    if (!varietyImpossible && (m.id === nb.prev || m.id === nb.next)) return false
    return accept(m)
  })
  if (candidates.length === 0) return null
  const keyed = candidates.map((m) => ({
    m,
    key: [
      shuffle ? 0 : (nb.counts.get(m.id) ?? 0),
      shuffle || prefs ? 0 : (MCQ_PENALTY[m.id] ?? 0),
      shuffle ? 0 : prefs ? prefs.indexOf(m.id) : nb.categories.has(m.category) ? 1 : 0,
      shuffle ? 0 : (ctx.arcIndex.get(m.id) ?? 99),
      rng.next(),
    ],
  }))
  keyed.sort((a, b) => compareKeys(a.key, b.key))
  return keyed[0]?.m ?? null
}

function compareKeys(a: number[], b: number[]): number {
  for (let i = 0; i < a.length; i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0)
    if (d !== 0) return d
  }
  return 0
}

// ---------------------------------------------------------------- item choice (§8.4)

type Role = 'opener' | 'finale' | 'normal'

function conceptWeight(ctx: Ctx, conceptId: string): number {
  const c = ctx.pack.pack.concepts.find((x) => x.id === conceptId)
  return (c?.importance ?? 1) * (ctx.focus.has(conceptId) ? 2 : 1)
}

function roleOf(slot: ArcSlot): Role {
  return slot === 'opener' ? 'opener' : slot === 'finale' ? 'finale' : 'normal'
}

/** Picks up to `n` items from `pool` by concept coverage; mutates `covered`. Order of the result is pick order. */
function pickItems(
  pool: Item[],
  n: number,
  role: Role,
  covered: Map<string, number>,
  ctx: Ctx,
): Item[] {
  let rest = pool
  if (role === 'opener') {
    const easy = pool.filter((i) => i.difficulty <= 2)
    if (easy.length >= n) rest = easy
  }
  const target = role === 'opener' ? 1 : role === 'finale' ? 3 : 2
  const out: Item[] = []
  const ratio = (i: Item): number => {
    if (i.conceptIds.length === 0) return 0
    let sum = 0
    for (const c of i.conceptIds) sum += (covered.get(c) ?? 0) / conceptWeight(ctx, c)
    return sum / i.conceptIds.length
  }
  while (out.length < n && rest.length > 0) {
    let best: Item | undefined
    let bestKey: number[] = []
    for (const i of rest) {
      const rnd = ctx.itemRand.get(i.id) ?? 0
      const key =
        role === 'finale'
          ? [-i.difficulty, ratio(i), rnd]
          : [ratio(i), Math.abs(i.difficulty - target), rnd]
      if (!best || compareKeys(key, bestKey) < 0) {
        best = i
        bestKey = key
      }
    }
    if (!best) break
    const chosen = best
    out.push(chosen)
    for (const c of chosen.conceptIds) covered.set(c, (covered.get(c) ?? 0) + 1)
    rest = rest.filter((i) => i !== chosen)
  }
  return out
}

/** pickItems plus mode-specific needs: fork-in-the-road reserves difficulty-3 shortcut items. */
function pickForMode(
  mode: DirectorMode,
  pool: Item[],
  n: number,
  role: Parameters<typeof pickItems>[2],
  covered: Map<string, number>,
  ctx: Ctx,
): Item[] {
  if (mode.id !== 'fork-in-the-road') return pickItems(pool, n, role, covered, ctx)
  // Every 3rd fork offers a shortcut with a difficulty-3 item (game-modes.md#fork-in-the-road).
  const hard = pickItems(
    pool.filter((i) => i.difficulty === 3),
    Math.floor(n / 3),
    'finale',
    covered,
    ctx,
  )
  const rest = pool.filter((i) => !hard.includes(i))
  return [...pickItems(rest, n - hard.length, role, covered, ctx), ...hard]
}

function byDifficulty(items: Item[]): Item[] {
  return items
    .map((it, idx) => ({ it, idx }))
    .sort((a, b) => a.it.difficulty - b.it.difficulty || a.idx - b.idx)
    .map((x) => x.it)
}

type Draft = { mode: DirectorMode; slot: ArcSlot; count: number }

/** Greedy allocation in play order, finale first. Returns the items per draft (possibly short). */
function allocate(drafts: Draft[], ctx: Ctx, reserved: ReadonlySet<string> = new Set()): Item[][] {
  const used = new Set(reserved)
  const covered = new Map<string, number>()
  const result: Item[][] = drafts.map(() => [])
  const order = drafts
    .map((_, i) => i)
    .sort((a, b) => {
      const fa = drafts[a]?.slot === 'finale' ? 0 : 1
      const fb = drafts[b]?.slot === 'finale' ? 0 : 1
      return fa - fb || a - b
    })
  for (const idx of order) {
    const d = drafts[idx]
    if (!d) continue
    const pool = itemsOfTypes(ctx.pack, d.mode.itemTypes).filter((i) => !used.has(i.id))
    const picked = pickForMode(d.mode, pool, d.count, roleOf(d.slot), covered, ctx)
    for (const p of picked) used.add(p.id)
    result[idx] = picked
  }
  return result
}

function roundSeconds(m: DirectorMode, n: number): number {
  return Math.round(m.overheadSeconds + n * spiOf(m))
}

function itemsThatFit(m: DirectorMode, shareSec: number): number {
  const n = Math.floor((shareSec - m.overheadSeconds) / spiOf(m))
  return Math.min(m.maxItems, Math.max(m.minItems, n))
}

function timeShares(slots: ArcSlot[]): number[] {
  const fixed = slots.reduce(
    (s, x) => s + (x === 'opener' ? OPENER_WEIGHT : x === 'finale' ? FINALE_WEIGHT : 0),
    0,
  )
  const others = slots.filter((x) => x !== 'opener' && x !== 'finale').length
  const raw = slots.map((x) =>
    x === 'opener'
      ? OPENER_WEIGHT
      : x === 'finale'
        ? FINALE_WEIGHT
        : others > 0
          ? (1 - fixed) / others
          : 0,
  )
  const sum = raw.reduce((a, b) => a + b, 0) || 1
  return raw.map((w) => w / sum)
}

// ---------------------------------------------------------------- reasons (§8.5)

function conceptNames(items: Item[], ctx: Ctx): string {
  const ids: string[] = []
  for (const i of items) for (const c of i.conceptIds) if (!ids.includes(c)) ids.push(c)
  return ids
    .slice(0, 3)
    .map((id) => ctx.pack.pack.concepts.find((c) => c.id === id)?.name ?? id)
    .join(', ')
}

function slideTitle(items: Item[], ctx: Ctx): string {
  const first = items[0]
  if (!first) return ''
  const idx = 'slide' in first && typeof first.slide === 'number' ? first.slide : first.slideRefs[0]
  const s = ctx.pack.pack.slides.find((x) => x.index === idx)
  return s?.title ?? `#${idx}`
}

function reasonFor(slot: ArcSlot, mode: DirectorMode, items: Item[], ctx: Ctx): PlanReason {
  const names = conceptNames(items, ctx)
  const base = { mode: mode.id, n: items.length, conceptNames: names }
  if (slot === 'slide')
    return { key: 'director.reason.slide', params: { ...base, slideTitle: slideTitle(items, ctx) } }
  if (slot === 'manual') return { key: 'director.reason.manual', params: base }
  return { key: `director.reason.${slot}`, params: base }
}

function makeRound(d: Draft, items: Item[], ctx: Ctx): DirectedRound {
  const sorted = d.slot === 'manual' ? items : byDifficulty(items)
  return {
    modeId: d.mode.id,
    itemIds: sorted.map((i) => i.id),
    estimatedSeconds: roundSeconds(d.mode, sorted.length),
    reason: reasonFor(d.slot, d.mode, sorted, ctx),
    teams: needsTeams(d.mode, ctx),
    slot: d.slot,
  }
}

function budgetWarnings(rounds: DirectedRound[], budgetSec: number, manual: boolean): string[] {
  const total = rounds.reduce((s, r) => s + r.estimatedSeconds, 0)
  const w: string[] = []
  if (rounds.length === 0) w.push('director.warning.noRounds')
  else if (total > budgetSec * (1 + BUDGET_TOLERANCE))
    w.push(`director.warning.overBudget:${total}/${budgetSec}`)
  else if (!manual && total < budgetSec * (1 - BUDGET_TOLERANCE))
    w.push(`director.warning.underBudget:${total}/${budgetSec}`)
  return w
}

// ---------------------------------------------------------------- plan

/** Narrows the pack to items on the chosen slides (DirectorSetup.slides, D50). */
export function restrictToSlides(input: PlanInput): PlanInput {
  const slides = input.setup.slides
  if (!slides || slides.length === 0) return input
  const set = new Set(slides)
  const items = input.pack.items.filter((i) => i.slideRefs.some((s) => set.has(s)))
  return { ...input, pack: { ...input.pack, items } }
}

export function plan(rawInput: PlanInput): PlanResult {
  const input = restrictToSlides(rawInput)
  const warnings: string[] = []
  const ctx = buildCtx(input, warnings)
  const durationMin = input.setup.durationMin ?? DEFAULT_DURATION_MIN
  const budgetSec = Math.max(60, durationMin * 60 - 60)
  if (input.setup.kind === 'manual') return planManual(input, ctx, budgetSec)

  if (ctx.eligible.length === 1) warnings.push('director.warning.limitedVariety')

  // Step 3: fill slots.
  const slots = applyVibe(arcTemplate(durationMin), input.setup.vibe)
  const chosen: Draft[] = []
  for (const slot of slots) {
    const nb = neighboursOf(
      chosen.map((c) => c.mode.id),
      ctx,
    )
    const mode = chooseMode(slot, ctx, nb, ctx.rng)
    if (!mode) {
      warnings.push(`director.warning.slotDropped:${slot}`)
      continue
    }
    chosen.push({ mode, slot, count: mode.minItems })
  }

  // Step 4: counts from time shares, then allocation.
  const shares = timeShares(chosen.map((c) => c.slot))
  chosen.forEach((d, i) => {
    let n = itemsThatFit(d.mode, budgetSec * (shares[i] ?? 0))
    if (d.slot === 'opener') n = Math.min(n, Math.max(OPENER_MAX_ITEMS, d.mode.minItems))
    if (d.slot === 'finale') n = Math.min(n, Math.max(FINALE_RESERVE_MAX, d.mode.minItems))
    d.count = n
  })
  let drafts = chosen
  let allocated = allocate(drafts, ctx)
  const keep = drafts.map((d, i) => (allocated[i]?.length ?? 0) >= d.mode.minItems)
  if (keep.some((k) => !k)) {
    drafts.forEach((d, i) => {
      if (!keep[i]) warnings.push(`director.warning.notEnoughItems:${d.mode.id}`)
    })
    drafts = drafts.filter((_, i) => keep[i])
    // Dropping a round may have made two equal modes adjacent: drop the later one.
    drafts = drafts.filter((d, i) => {
      if (i > 0 && drafts[i - 1]?.mode.id === d.mode.id && ctx.eligible.length > 1) {
        warnings.push(`director.warning.slotDropped:${d.slot}`)
        return false
      }
      return true
    })
    allocated = allocate(drafts, ctx)
  }
  drafts.forEach((d, i) => {
    d.count = allocated[i]?.length ?? 0
  })

  // Spend leftover time on additional items (step 4.2: "largest n that fits").
  let progress = true
  while (progress) {
    progress = false
    const total = drafts.reduce((s, d) => s + roundSeconds(d.mode, d.count), 0)
    const left = budgetSec - total
    for (let i = 0; i < drafts.length; i++) {
      const d = drafts[i]
      if (!d || d.slot === 'opener' || d.count >= d.mode.maxItems) continue
      if (left < spiOf(d.mode) / 2) continue
      d.count += 1
      const trial = allocate(drafts, ctx)
      const ok = drafts.every((x, j) => (trial[j]?.length ?? 0) === x.count)
      if (ok) {
        allocated = trial
        progress = true
        break
      }
      d.count -= 1
    }
  }

  const rounds = drafts.map((d, i) => makeRound(d, allocated[i] ?? [], ctx))
  warnings.push(...budgetWarnings(rounds, budgetSec, false))
  return { rounds, warnings }
}

// ---------------------------------------------------------------- manual (§8.8)

function planManual(input: PlanInput, ctx: Ctx, budgetSec: number): PlanResult {
  const warnings = ctx.warnings
  const implemented = input.implementedModes ?? implementedIds(input.modes)
  const disabled = new Set(input.setup.disabledModes ?? [])
  const manual = input.setup.manualRounds ?? []
  const drafts: Draft[] = []
  const explicit: (Item[] | null)[] = []
  const used = new Set<string>()
  const byId = new Map(input.pack.items.map((i) => [i.id, i]))
  const counts = new Map<string, number>()
  let prev: string | undefined

  for (const r of manual) {
    const mode = ctx.modes.get(r.modeId)
    if (!mode) {
      warnings.push(`director.warning.unknownMode:${r.modeId}`)
      continue
    }
    if (!implemented.has(mode.id)) warnings.push(`director.warning.notImplemented:${mode.id}`)
    if (disabled.has(mode.id)) warnings.push(`director.warning.disabledMode:${mode.id}`)
    if (input.playerCount < mode.minPlayers)
      warnings.push(`director.warning.tooFewPlayers:${mode.id}`)
    if (
      !playerFit(mode, input.playerCount, 'on') ||
      (input.playerCount > mode.maxPlayers && ctx.teamsSetting === 'off')
    )
      warnings.push(`director.warning.tooManyPlayers:${mode.id}`)
    if (prev === mode.id) warnings.push(`director.warning.sameModeTwice:${mode.id}`)
    const c = (counts.get(mode.id) ?? 0) + 1
    counts.set(mode.id, c)
    if (c > modeCap(mode.id)) warnings.push(`director.warning.tooManyRounds:${mode.id}`)
    prev = mode.id

    let items: Item[] | null = null
    if (r.itemIds) {
      items = []
      for (const id of r.itemIds) {
        const it = byId.get(id)
        if (!it) warnings.push(`director.warning.unknownItem:${id}`)
        else if (used.has(id)) warnings.push(`director.warning.itemReused:${id}`)
        else {
          if (!mode.itemTypes.includes(it.type))
            warnings.push(`director.warning.wrongItemType:${id}`)
          used.add(id)
          items.push(it)
        }
      }
      if (items.length === 0) items = null
    }
    drafts.push({ mode, slot: 'manual', count: 0 })
    explicit.push(items)
  }

  // Fill missing items (step 4) from the shared time budget.
  const covered = new Map<string, number>()
  for (const items of explicit)
    for (const it of items ?? [])
      for (const c of it.conceptIds) covered.set(c, (covered.get(c) ?? 0) + 1)
  const share = drafts.length > 0 ? budgetSec / drafts.length : 0
  const filled = drafts.map((d, i) => {
    const given = explicit[i]
    if (given) return given
    const pool = itemsOfTypes(input.pack, d.mode.itemTypes).filter((it) => !used.has(it.id))
    const items = byDifficulty(
      pickForMode(d.mode, pool, itemsThatFit(d.mode, share), 'normal', covered, ctx),
    )
    for (const it of items) used.add(it.id)
    return items
  })
  drafts.forEach((d, i) => {
    const n = filled[i]?.length ?? 0
    d.count = n
    if (n < d.mode.minItems) warnings.push(`director.warning.tooFewItems:${d.mode.id}`)
    if (n > d.mode.maxItems) warnings.push(`director.warning.tooManyItems:${d.mode.id}`)
  })
  const rounds = drafts.map((d, i) => makeRound(d, filled[i] ?? [], ctx))
  warnings.push(...budgetWarnings(rounds, budgetSec, true))
  return { rounds, warnings }
}

// ---------------------------------------------------------------- reroll (host:rerollRound)

/**
 * Replaces the mode of round `index` with an alternative (never the current mode, never equal to a
 * neighbour, respecting caps and item availability). The new round keeps roughly the old duration.
 * Other rounds are untouched. `nonce` lets the host reroll repeatedly with different results.
 */
export function rerollRound(
  input: PlanInput,
  current: PlanResult,
  index: number,
  nonce = 1,
): PlanResult {
  input = restrictToSlides(input)
  const old = current.rounds[index]
  if (!old)
    return {
      rounds: current.rounds,
      warnings: [...current.warnings, 'director.warning.noSuchRound'],
    }
  const warnings: string[] = []
  const ctx = buildCtx(input, warnings)
  const rng = createRng(input.seed).fork(`reroll:${index}:${nonce}`)
  const others = current.rounds.filter((_, i) => i !== index)
  const usedIds = new Set(others.flatMap((r) => r.itemIds))
  const ids = current.rounds.map((r) => r.modeId)
  const nb = neighboursOf(ids, ctx, index)
  const available = (m: DirectorMode): boolean =>
    m.id !== old.modeId &&
    itemsOfTypes(ctx.pack, m.itemTypes).filter((i) => !usedIds.has(i.id)).length >= m.minItems
  const slot: ArcSlot = old.slot
  const mode =
    chooseMode(slot, ctx, nb, rng, available, true) ??
    chooseMode('main', ctx, nb, rng, available, true)
  if (!mode)
    return {
      rounds: current.rounds,
      warnings: [...current.warnings, 'director.warning.noAlternative'],
    }

  const n = itemsThatFit(mode, old.estimatedSeconds)
  const covered = new Map<string, number>()
  for (const r of others)
    for (const id of r.itemIds)
      for (const c of ctx.pack.items.find((i) => i.id === id)?.conceptIds ?? [])
        covered.set(c, (covered.get(c) ?? 0) + 1)
  const pool = itemsOfTypes(ctx.pack, mode.itemTypes).filter((i) => !usedIds.has(i.id))
  const items = pickItems(pool, n, roleOf(slot), covered, ctx)
  const draft: Draft = { mode, slot, count: items.length }
  const rounds = current.rounds.map((r, i) => (i === index ? makeRound(draft, items, ctx) : r))
  return { rounds, warnings: current.warnings }
}
