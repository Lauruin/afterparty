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

/** Confidently Wrong rules (docs/game-modes.md#confidently-wrong). */

export const WRITE_MS = 60_000
export const VOTE_MS = 25_000
export const TRUTH_MS = 10_000

import { MAX_ENTRY_LENGTH } from './constants.ts'

export { MAX_ENTRY_LENGTH }
/** At most this many entries on the ballot (a sample if more). */
export const MAX_BALLOT = 8
/** Seeds fill the ballot up to this many entries so there is always a choice. */
export const MIN_BALLOT = 3
export const POINTS_PER_VOTE = 300
export const POINTS_TOP_BONUS = 200

export interface WrongTask {
  itemId: string
  prompt: string
  truth: string
  seeds: string[]
  explanation: string
  slide: number
}

export interface Entry {
  text: string
  key: string
  at: number
  /** Player who wrote the current version (in teams: the last editor). */
  by: string
}

export interface BallotEntry {
  id: string
  text: string
  /** Players who wrote it (equal entries are merged); empty = an AI seed. */
  authors: string[]
}

export interface Vote {
  entry: string
  elapsedMs: number
  at: number
}

export interface WrongState {
  tasks: WrongTask[]
  index: number
  entries: Record<string, Entry>
  /** Entries hidden by moderation (owner ids); removed before `vote`. */
  hidden: string[]
  /** Players who submitted at least once this item (team rounds end early on these). */
  wrote: string[]
  /** Team rounds (T4.6): playerId → team id. Empty = everyone writes alone. */
  teams: Record<string, string>
  ballot: BallotEntry[] | null
  votes: Record<string, Vote>
  shownAt: number
  limitMs: number
  results: {
    points: Record<string, number>
    votesFor: Record<string, string[]>
    /** Ballot ids of the most-voted player entries (ties share the bonus). */
    winners: string[]
  } | null
}

export function buildTask(item: Item): WrongTask | null {
  if (item.type !== 'misconception') return null
  return {
    itemId: item.id,
    prompt: item.prompt,
    truth: item.truth,
    seeds: [...item.seeds],
    explanation: item.explanation,
    slide: item.slideRefs[0] ?? 1,
  }
}

export function createState(items: readonly Item[]): WrongState {
  return {
    tasks: items.map(buildTask).filter((t): t is WrongTask => t !== null),
    index: 0,
    entries: {},
    hidden: [],
    teams: {},
    wrote: [],
    ballot: null,
    votes: {},
    shownAt: 0,
    limitMs: 0,
    results: null,
  }
}

/** Owner of an entry: the player's team in team rounds, else the player. */
export function ownerOf(s: WrongState, playerId: string): string {
  return s.teams[playerId] || playerId
}

export function startWrite(
  s: WrongState,
  index: number,
  teams: Readonly<Record<string, string>> = {},
): void {
  s.index = index
  s.teams = { ...teams }
  s.wrote = []
  s.entries = {}
  s.hidden = []
  s.ballot = null
  s.votes = {}
  s.results = null
  s.shownAt = 0
}

export type WriteResult = 'ok' | 'isTruth' | 'empty' | 'closed'

/** A player's wrong explanation; re-submitting replaces it. Writing the truth is refused. */
export function writeEntry(
  s: WrongState,
  playerId: string,
  raw: unknown,
  now: number,
): WriteResult {
  const task = s.tasks[s.index]
  if (!task || s.ballot) return 'closed'
  const entry = cleanEntry(raw, MAX_ENTRY_LENGTH)
  if (!entry) return 'empty'
  if (isMatch(entry.text, [task.truth])) return 'isTruth'
  s.entries[ownerOf(s, playerId)] = { text: entry.text, key: entry.key, at: now, by: playerId }
  if (!s.wrote.includes(playerId)) s.wrote.push(playerId)
  return 'ok'
}

/** Moderation (T4.1): hide a player's entry before the vote. */
export function hideEntry(s: WrongState, owner: string): void {
  if (!s.ballot && !s.hidden.includes(owner)) s.hidden.push(owner)
}

export function allWritten(s: WrongState, connected: readonly string[]): boolean {
  // Team rounds: wait until every member has sent something, so the team can still discuss
  // and edit after the first draft (D60).
  const teamRound = Object.keys(s.teams).length > 0
  return (
    connected.length > 0 &&
    connected.every((id) =>
      teamRound
        ? Object.values(s.entries).some((e) => e.by === id) || s.wrote.includes(id)
        : s.entries[ownerOf(s, id)] !== undefined,
    )
  )
}

/** Builds the anonymous ballot: merged player entries (sampled to 8), seeds up to 3. Shuffled. */
export function startVote(s: WrongState, rng: Rng, now: number, limitMs: number): void {
  const task = s.tasks[s.index]
  if (!task || s.ballot) return
  const visible = Object.entries(s.entries)
    .filter(([id]) => !s.hidden.includes(id))
    .sort((a, b) => a[1].at - b[1].at)
    .map(([author, e]) => ({ author, key: e.key, text: e.text }))
  let groups = dedupeEntries(visible)
  if (groups.length > MAX_BALLOT) groups = rng.shuffle(groups).slice(0, MAX_BALLOT)
  const ballot: Omit<BallotEntry, 'id'>[] = groups.map((g) => ({
    text: g.text,
    authors: g.authors,
  }))
  const keys = new Set(groups.map((g) => g.key))
  for (const seed of task.seeds) {
    if (ballot.length >= MIN_BALLOT) break
    const key = cleanEntry(seed, 500)?.key ?? seed
    if (keys.has(key)) continue
    keys.add(key)
    ballot.push({ text: seed, authors: [] })
  }
  s.ballot = rng.shuffle(ballot).map((b, i) => ({ ...b, id: `e${i}` }))
  s.votes = {}
  s.shownAt = now
  s.limitMs = limitMs
}

/** Entries a player may vote for: not their own. */
export function ballotFor(s: WrongState, playerId: string): BallotEntry[] {
  const owner = ownerOf(s, playerId)
  return (s.ballot ?? []).filter((b) => !b.authors.includes(owner))
}

export function vote(s: WrongState, playerId: string, entryId: string, now: number): boolean {
  if (!s.ballot || s.results || s.votes[playerId]) return false
  if (!ballotFor(s, playerId).some((b) => b.id === entryId)) return false
  s.votes[playerId] = {
    entry: entryId,
    elapsedMs: Math.min(Math.max(now - s.shownAt, 0), s.limitMs),
    at: now,
  }
  return true
}

export function allVoted(s: WrongState, connected: readonly string[]): boolean {
  return (
    connected.length > 0 &&
    connected.every((id) => s.votes[id] !== undefined || ballotFor(s, id).length === 0)
  )
}

function pickedEntry(ballot: readonly BallotEntry[], id: string) {
  const b = ballot.find((x) => x.id === id)
  return b ? { text: b.text, seed: b.authors.length === 0 } : {}
}

export interface ScoreOutput {
  events: ScoreEvent[]
  log: Omit<AnswerLogEntry, 'roundIndex' | 'modeId'>[]
}

/** +300 per vote to each author; +200 to the authors of the most-voted player entry (ties too). */
export function scoreItem(
  s: WrongState,
  participants: readonly string[],
  now: number,
): ScoreOutput {
  const task = s.tasks[s.index]
  const ballot = s.ballot ?? []
  const votesFor: Record<string, string[]> = {}
  for (const b of ballot) votesFor[b.id] = []
  for (const id of participants) {
    const v = s.votes[id]
    if (v) votesFor[v.entry]?.push(id)
  }
  const points: Record<string, number> = {}
  const add = (id: string, n: number) => {
    points[id] = (points[id] ?? 0) + n
  }
  // Team rounds: every member of the authoring team scores.
  const credit = (owner: string, n: number) => {
    for (const m of membersOf(owner, s.teams)) add(m, n)
  }
  for (const b of ballot)
    for (const a of b.authors) credit(a, POINTS_PER_VOTE * (votesFor[b.id]?.length ?? 0))
  const playerEntries = ballot.filter((b) => b.authors.length > 0)
  const top = Math.max(0, ...playerEntries.map((b) => votesFor[b.id]?.length ?? 0))
  const winners =
    top > 0
      ? playerEntries.filter((b) => (votesFor[b.id]?.length ?? 0) === top).map((b) => b.id)
      : []
  for (const w of winners)
    for (const a of ballot.find((b) => b.id === w)?.authors ?? []) credit(a, POINTS_TOP_BONUS)

  const log: ScoreOutput['log'] = []
  if (task)
    for (const id of participants) {
      const v = s.votes[id]
      log.push({
        itemId: task.itemId,
        playerId: id,
        // Text and origin of the picked entry feed the report's "best fooling lies" (T6.5).
        answer: v ? { entry: v.entry, ...pickedEntry(ballot, v.entry) } : null,
        // Votes are opinions, not right/wrong (counted as answered in the report).
        correct: null,
        elapsedMs: v ? v.elapsedMs : null,
        points: 0,
        at: v?.at ?? now,
      })
    }
  for (const l of log) l.points = points[l.playerId] ?? 0
  const events: ScoreEvent[] = Object.entries(points)
    .filter(([, n]) => n > 0)
    .map(([playerId, n]) => ({
      playerId,
      points: n,
      reason: 'vote',
      ...(task ? { itemId: task.itemId } : {}),
    }))
  s.results = { points, votesFor, winners }
  return { events, log }
}

// ------------------------------------------------------------------------------ views

export interface WrongView {
  index: number
  total: number
  prompt: string
  written: number
  /** vote: anonymous ballot. */
  ballot: { id: string; text: string }[] | null
  voted: number
  /** Only in `truth`. */
  reveal: {
    ballot: { id: string; text: string; authors: string[]; votes: string[]; winner: boolean }[]
    truth: string
    explanation: string
    slide: number
  } | null
}

export function publicView(s: WrongState, phase: string): WrongView | null {
  const task = s.tasks[s.index]
  if (!task) return null
  const view: WrongView = {
    index: s.index,
    total: s.tasks.length,
    prompt: task.prompt,
    written: Object.keys(s.entries).length,
    ballot: null,
    voted: Object.keys(s.votes).length,
    reveal: null,
  }
  if ((phase === 'vote' || phase === 'truth') && s.ballot)
    view.ballot = s.ballot.map((b) => ({ id: b.id, text: b.text }))
  if (phase === 'truth' && s.ballot && s.results) {
    const r = s.results
    view.reveal = {
      ballot: [...s.ballot]
        .sort((a, b) => (r.votesFor[b.id]?.length ?? 0) - (r.votesFor[a.id]?.length ?? 0))
        .map((b) => ({
          id: b.id,
          text: b.text,
          authors: b.authors.flatMap((a) => membersOf(a, s.teams)),
          votes: r.votesFor[b.id] ?? [],
          winner: r.winners.includes(b.id),
        })),
      truth: task.truth,
      explanation: task.explanation,
      slide: task.slide,
    }
  }
  return view
}

export interface WrongPrivate {
  index: number
  myEntry: string | null
  /** write: ideas for the "inspire me" button. */
  seeds: string[] | null
  ballot: { id: string; text: string }[] | null
  myVote: string | null
  result: { points: number; votes: number; winner: boolean } | null
}

export function privateView(s: WrongState, phase: string, playerId: string): WrongPrivate {
  const task = s.tasks[s.index]
  const p: WrongPrivate = {
    index: s.index,
    myEntry: s.entries[ownerOf(s, playerId)]?.text ?? null,
    seeds: phase === 'write' && task ? task.seeds : null,
    ballot: null,
    myVote: s.votes[playerId]?.entry ?? null,
    result: null,
  }
  if (phase === 'vote' && s.ballot)
    p.ballot = ballotFor(s, playerId).map((b) => ({ id: b.id, text: b.text }))
  if (phase === 'truth' && s.results && s.ballot) {
    const mine = s.ballot.filter((b) => b.authors.includes(ownerOf(s, playerId)))
    const r = s.results
    p.result = {
      points: r.points[playerId] ?? 0,
      votes: mine.reduce((n, b) => n + (r.votesFor[b.id]?.length ?? 0), 0),
      winner: mine.some((b) => r.winners.includes(b.id)),
    }
  }
  return p
}
