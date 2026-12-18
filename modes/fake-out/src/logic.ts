import {
  type AnswerLogEntry,
  cleanEntry,
  dedupeEntries,
  type Item,
  isMatch,
  membersOf,
  type Rng,
  type ScoreEvent,
} from '@afterparty/engine'

/** Fake Out rules (docs/game-modes.md#fake-out). */

export const WRITE_MS = 45_000
export const CHOOSE_MS = 25_000
/** Reveal: about 3 s per option, clamped. */
export const REVEAL_MS_PER_OPTION = 3000
export const REVEAL_MIN_MS = 9000
export const REVEAL_MAX_MS = 24_000

import { MAX_LIE_LENGTH } from './constants.ts'

export { MAX_LIE_LENGTH }
export const MIN_OPTIONS = 4
export const MAX_OPTIONS = 9
export const POINTS_TRUTH = 1000
export const POINTS_PER_FOOLED = 500
/** AI decoys assigned to players who did not write: half points (game-modes.md). */
export const POINTS_PER_FOOLED_AI = 250

export interface FakeTask {
  itemId: string
  prompt: string
  truth: string
  accepted: string[]
  decoys: string[]
  explanation: string
  slide: number
}

export type OptionKind = 'truth' | 'lie' | 'decoy'

export interface FakeOption {
  id: string
  text: string
  kind: OptionKind
  /** Owners (players, or team ids in team rounds) who wrote this lie; duplicates credit all. */
  authors: string[]
  /** Owners who did not write and got this AI decoy assigned as theirs (half points). */
  assigned: string[]
}

export interface Lie {
  text: string
  key: string
  at: number
  /** Player who wrote the current version (in teams: the last editor). */
  by: string
}

export interface Choice {
  option: string
  elapsedMs: number
  at: number
}

export interface FakeState {
  tasks: FakeTask[]
  index: number
  /** Current item: one lie per player (last edit wins until `choose`). */
  lies: Record<string, Lie>
  /** Lies hidden by moderation (owner ids); removed before `choose`. */
  hidden: string[]
  /** Players who submitted at least once this item (team rounds end early on these). */
  wrote: string[]
  /** Team rounds (T4.6): playerId → team id. Empty = everyone plays alone. */
  teams: Record<string, string>
  /** Built when `choose` starts; null before. */
  options: FakeOption[] | null
  choices: Record<string, Choice>
  shownAt: number
  limitMs: number
  results: {
    points: Record<string, number>
    /** option id → players who picked it */
    pickedBy: Record<string, string[]>
  } | null
}

export function buildTask(item: Item): FakeTask | null {
  if (item.type !== 'bluff') return null
  return {
    itemId: item.id,
    prompt: item.prompt,
    truth: item.answer,
    accepted: [item.answer, ...item.acceptedAnswers],
    decoys: [...item.aiDecoys],
    explanation: item.explanation,
    slide: item.slideRefs[0] ?? 1,
  }
}

export function createState(items: readonly Item[]): FakeState {
  return {
    tasks: items.map(buildTask).filter((t): t is FakeTask => t !== null),
    index: 0,
    lies: {},
    hidden: [],
    teams: {},
    wrote: [],
    options: null,
    choices: {},
    shownAt: 0,
    limitMs: 0,
    results: null,
  }
}

/** Owner of a player's lie: their team in team rounds, else themselves. */
export function ownerOf(s: FakeState, playerId: string): string {
  return s.teams[playerId] || playerId
}

export function startWrite(
  s: FakeState,
  index: number,
  teams: Readonly<Record<string, string>> = {},
): void {
  s.index = index
  s.teams = { ...teams }
  s.wrote = []
  s.lies = {}
  s.hidden = []
  s.options = null
  s.choices = {}
  s.results = null
  s.shownAt = 0
}

export type WriteResult = 'ok' | 'tooClose' | 'empty' | 'closed'

/** A player's lie. Re-submitting replaces it. Lies that match the truth are refused. */
export function writeLie(s: FakeState, playerId: string, raw: unknown, now: number): WriteResult {
  const task = s.tasks[s.index]
  if (!task || s.options) return 'closed'
  const entry = cleanEntry(raw, MAX_LIE_LENGTH)
  if (!entry) return 'empty'
  if (isMatch(entry.text, task.accepted)) return 'tooClose'
  // Teams: one lie per team, any member may edit it, the last edit wins (game-modes.md).
  s.lies[ownerOf(s, playerId)] = { text: entry.text, key: entry.key, at: now, by: playerId }
  if (!s.wrote.includes(playerId)) s.wrote.push(playerId)
  return 'ok'
}

/** Moderation (T4.1): hide a player's lie; it will not be shown in `choose`. */
export function hideLie(s: FakeState, owner: string): void {
  if (!s.options && !s.hidden.includes(owner)) s.hidden.push(owner)
}

export function allWritten(s: FakeState, connected: readonly string[]): boolean {
  // Team rounds: wait until every member has sent something, so the team can still discuss
  // and edit after the first draft (D60).
  const teamRound = Object.keys(s.teams).length > 0
  return (
    connected.length > 0 &&
    connected.every((id) =>
      teamRound
        ? Object.values(s.lies).some((e) => e.by === id) || s.wrote.includes(id)
        : s.lies[ownerOf(s, id)] !== undefined,
    )
  )
}

/**
 * Builds the option list when `choose` starts: the truth, deduplicated lies (at most
 * MAX_OPTIONS - 1, sampled), AI decoys assigned to players who did not write, and more AI
 * decoys until there are MIN_OPTIONS options. Shuffled.
 */
export function startChoose(
  s: FakeState,
  participants: readonly string[],
  rng: Rng,
  now: number,
  limitMs: number,
): void {
  const task = s.tasks[s.index]
  if (!task || s.options) return
  const visible = Object.entries(s.lies)
    .filter(([id]) => !s.hidden.includes(id))
    .sort((a, b) => a[1].at - b[1].at)
    .map(([author, l]) => ({ author, key: l.key, text: l.text }))
  let groups = dedupeEntries(visible)
  if (groups.length > MAX_OPTIONS - 1) groups = rng.shuffle(groups).slice(0, MAX_OPTIONS - 1)
  const options: Omit<FakeOption, 'id'>[] = [
    { text: task.truth, kind: 'truth', authors: [], assigned: [] },
    ...groups.map((g) => ({
      text: g.text,
      kind: 'lie' as const,
      authors: g.authors,
      assigned: [],
    })),
  ]
  // AI decoys that do not duplicate a player lie.
  const lieKeys = new Set(groups.map((g) => g.key))
  const decoys = task.decoys
    .map((d) => ({ text: d, key: cleanEntry(d, 200)?.key ?? d }))
    .filter((d) => !lieKeys.has(d.key))
    .map((d) => ({ text: d.text, kind: 'decoy' as const, authors: [], assigned: [] as string[] }))
  const owners = [...new Set(participants.map((id) => ownerOf(s, id)))]
  const silent = owners.filter((id) => s.lies[id] === undefined || s.hidden.includes(id))
  const usedDecoys: typeof decoys = []
  // Silent players share the decoys round-robin, so each of them has "their" lie.
  silent.forEach((id, i) => {
    const d = decoys[i % Math.max(1, decoys.length)]
    if (!d) return
    d.assigned.push(id)
    if (!usedDecoys.includes(d)) usedDecoys.push(d)
  })
  for (const d of decoys) {
    if (usedDecoys.includes(d)) continue
    if (options.length + usedDecoys.length >= MIN_OPTIONS) break
    usedDecoys.push(d)
  }
  for (const d of usedDecoys) {
    if (options.length >= MAX_OPTIONS) break
    options.push(d)
  }
  s.options = rng.shuffle(options).map((o, i) => ({ ...o, id: `o${i}` }))
  s.choices = {}
  s.shownAt = now
  s.limitMs = limitMs
}

/** Options a player may pick: not their own lie or assigned decoy. */
export function optionsFor(s: FakeState, playerId: string): FakeOption[] {
  const owner = ownerOf(s, playerId)
  return (s.options ?? []).filter((o) => !o.authors.includes(owner) && !o.assigned.includes(owner))
}

export function choose(s: FakeState, playerId: string, optionId: string, now: number): boolean {
  if (!s.options || s.results || s.choices[playerId]) return false
  if (!optionsFor(s, playerId).some((o) => o.id === optionId)) return false
  s.choices[playerId] = {
    option: optionId,
    elapsedMs: Math.min(Math.max(now - s.shownAt, 0), s.limitMs),
    at: now,
  }
  return true
}

export function allChosen(s: FakeState, connected: readonly string[]): boolean {
  // Players with nothing to pick (all options are theirs) count as done.
  return (
    connected.length > 0 &&
    connected.every((id) => s.choices[id] !== undefined || optionsFor(s, id).length === 0)
  )
}

export interface ScoreOutput {
  events: ScoreEvent[]
  log: Omit<AnswerLogEntry, 'roundIndex' | 'modeId'>[]
}

/** +1000 for the truth; +500 per fooled player to each author; +250 for an assigned AI decoy. */
export function scoreItem(s: FakeState, participants: readonly string[], now: number): ScoreOutput {
  const task = s.tasks[s.index]
  const options = s.options ?? []
  const points: Record<string, number> = {}
  const pickedBy: Record<string, string[]> = {}
  const add = (id: string, n: number) => {
    points[id] = (points[id] ?? 0) + n
  }
  for (const o of options) pickedBy[o.id] = []
  const log: ScoreOutput['log'] = []
  for (const id of participants) {
    const c = s.choices[id]
    const o = c ? options.find((x) => x.id === c.option) : undefined
    if (o) {
      pickedBy[o.id]?.push(id)
      if (o.kind === 'truth') add(id, POINTS_TRUTH)
      // Team rounds: every member of the fooling team scores (game-modes.md "scores for the team").
      const mine = ownerOf(s, id)
      for (const a of o.authors)
        if (a !== mine) for (const m of membersOf(a, s.teams)) add(m, POINTS_PER_FOOLED)
      for (const a of o.assigned)
        if (a !== mine) for (const m of membersOf(a, s.teams)) add(m, POINTS_PER_FOOLED_AI)
    }
    if (task)
      log.push({
        itemId: task.itemId,
        playerId: id,
        answer: o ? { kind: o.kind, text: o.text } : null,
        correct: o ? o.kind === 'truth' : false,
        elapsedMs: c ? c.elapsedMs : null,
        points: 0,
        at: c?.at ?? now,
      })
  }
  const events: ScoreEvent[] = Object.entries(points)
    .filter(([, n]) => n > 0)
    .map(([playerId, n]) => ({
      playerId,
      points: n,
      reason: 'fake-out',
      ...(task ? { itemId: task.itemId } : {}),
    }))
  for (const l of log) l.points = points[l.playerId] ?? 0
  s.results = { points, pickedBy }
  return { events, log }
}

export function revealMs(s: FakeState): number {
  const n = s.options?.length ?? MIN_OPTIONS
  return Math.min(REVEAL_MAX_MS, Math.max(REVEAL_MIN_MS, n * REVEAL_MS_PER_OPTION))
}

// ------------------------------------------------------------------------------ views

export interface FakeView {
  index: number
  total: number
  prompt: string
  /** write: how many have written (never what). */
  written: number
  /** choose: the options without kind or authors. */
  options: { id: string; text: string }[] | null
  chosen: number
  /** Only in `reveal`. */
  reveal: {
    options: {
      id: string
      text: string
      kind: OptionKind
      authors: string[]
      assigned: string[]
      pickedBy: string[]
    }[]
    truthId: string
    explanation: string
    slide: number
  } | null
}

export function publicView(s: FakeState, phase: string): FakeView | null {
  const task = s.tasks[s.index]
  if (!task) return null
  const view: FakeView = {
    index: s.index,
    total: s.tasks.length,
    prompt: task.prompt,
    written: Object.keys(s.lies).length,
    options: null,
    chosen: Object.keys(s.choices).length,
    reveal: null,
  }
  if ((phase === 'choose' || phase === 'reveal') && s.options)
    view.options = s.options.map((o) => ({ id: o.id, text: o.text }))
  if (phase === 'reveal' && s.options && s.results) {
    const results = s.results
    view.reveal = {
      // Lies first (most fooled last for suspense), the truth at the end.
      options: [...s.options]
        .sort(
          (a, b) =>
            (a.kind === 'truth' ? 1 : 0) - (b.kind === 'truth' ? 1 : 0) ||
            (results.pickedBy[a.id]?.length ?? 0) - (results.pickedBy[b.id]?.length ?? 0),
        )
        .map((o) => ({
          id: o.id,
          text: o.text,
          kind: o.kind,
          // Owners expanded to player ids so the host can show names (teams too).
          authors: o.authors.flatMap((a) => membersOf(a, s.teams)),
          assigned: o.assigned.flatMap((a) => membersOf(a, s.teams)),
          pickedBy: results.pickedBy[o.id] ?? [],
        })),
      truthId: s.options.find((o) => o.kind === 'truth')?.id ?? '',
      explanation: task.explanation,
      slide: task.slide,
    }
  }
  return view
}

export interface FakePrivate {
  index: number
  myLie: string | null
  /** choose: what this player may pick. */
  options: { id: string; text: string }[] | null
  myChoice: string | null
  result: { points: number; pickedTruth: boolean; fooled: number } | null
}

export function privateView(s: FakeState, phase: string, playerId: string): FakePrivate {
  const owner = ownerOf(s, playerId)
  const own = s.lies[owner]
  const p: FakePrivate = {
    index: s.index,
    myLie: own?.text ?? null,
    options: null,
    myChoice: s.choices[playerId]?.option ?? null,
    result: null,
  }
  if (phase === 'choose' && s.options)
    p.options = optionsFor(s, playerId).map((o) => ({ id: o.id, text: o.text }))
  if (phase === 'reveal' && s.results && s.options) {
    const mine = s.options.filter((o) => o.authors.includes(owner) || o.assigned.includes(owner))
    const picked = s.options.find((o) => o.id === s.choices[playerId]?.option)
    p.result = {
      points: s.results.points[playerId] ?? 0,
      pickedTruth: picked?.kind === 'truth',
      fooled: mine.reduce(
        (n, o) =>
          n + (s.results?.pickedBy[o.id]?.filter((x) => ownerOf(s, x) !== owner).length ?? 0),
        0,
      ),
    }
  }
  return p
}
