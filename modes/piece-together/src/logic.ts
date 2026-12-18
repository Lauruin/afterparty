import {
  type AnswerLogEntry,
  type Item,
  type Rng,
  type ScoreEvent,
  slideInfo,
} from '@afterparty/engine'
import type { PackRuntime } from '@afterparty/pack-schema'

/** Piece Together rules (docs/game-modes.md#piece-together): a co-op slide puzzle. */

export const BUILD_MS = 90_000
export const REVEAL_MS = 6000
export const TEAM_BONUS = 1000
export const PIECE_POINTS = 100
export const MAX_PIECES_PER_PLAYER = 4

export interface Puzzle {
  itemId: string
  slide: number
  aspect: number
  cols: number
  rows: number
  explanation: string
  /** pieces[p] = cell index of piece p (secret mapping; the crop itself shows it visually). */
  pieces: number[]
}

export interface PuzzleState {
  puzzles: Puzzle[]
  index: number
  shownAt: number
  limitMs: number
  /** Piece ids each player holds. */
  hands: Record<string, number[]>
  /** cell → piece placed there. */
  placed: Record<number, number>
  placedBy: Record<number, string>
  /** Last wrong attempt per player (piece, time) for the "bounce" on the phone. */
  bounce: Record<string, { piece: number; at: number }>
  completedAt: number | null
  bonusAwarded: boolean
}

export function buildPuzzle(item: Item, pack: PackRuntime, rng: Rng): Puzzle | null {
  if (item.type !== 'puzzle') return null
  const n = item.cols * item.rows
  return {
    itemId: item.id,
    slide: item.slide,
    aspect: slideInfo(pack, item.slide).aspect,
    cols: item.cols,
    rows: item.rows,
    explanation: item.explanation,
    pieces: rng.shuffle(Array.from({ length: n }, (_, i) => i)),
  }
}

export function createState(items: readonly Item[], pack: PackRuntime, rng: Rng): PuzzleState {
  return {
    puzzles: items.map((i) => buildPuzzle(i, pack, rng)).filter((p): p is Puzzle => p !== null),
    index: 0,
    shownAt: 0,
    limitMs: 0,
    hands: {},
    placed: {},
    placedBy: {},
    bounce: {},
    completedAt: null,
    bonusAwarded: false,
  }
}

/**
 * Deals pieces round-robin, 1 to 4 per player. With fewer pieces than players, pieces are
 * shared (several players hold the same piece; the first to place it wins it).
 */
export function deal(s: PuzzleState, playerIds: readonly string[], rng: Rng): void {
  const puzzle = s.puzzles[s.index]
  s.hands = {}
  if (!puzzle || playerIds.length === 0) return
  const pieces = rng.shuffle(puzzle.pieces.map((_, i) => i))
  const players = rng.shuffle(playerIds)
  for (const id of players) s.hands[id] = []
  if (pieces.length >= players.length) {
    const cap = Math.max(MAX_PIECES_PER_PLAYER, Math.ceil(pieces.length / players.length))
    pieces.forEach((p, i) => {
      const hand = s.hands[players[i % players.length] as string]
      if (hand && hand.length < cap) hand.push(p)
    })
  } else {
    players.forEach((id, i) => {
      s.hands[id] = [pieces[i % pieces.length] as number]
    })
  }
}

/** A late joiner shares a random unplaced piece. */
export function dealLate(s: PuzzleState, playerId: string, rng: Rng): void {
  if (s.hands[playerId]) return
  const puzzle = s.puzzles[s.index]
  if (!puzzle) return
  const placedPieces = new Set(Object.values(s.placed))
  const open = puzzle.pieces.map((_, i) => i).filter((p) => !placedPieces.has(p))
  s.hands[playerId] = open.length > 0 ? [rng.pick(open)] : []
}

export function startPuzzle(s: PuzzleState, index: number, now: number, limitMs: number): void {
  s.index = index
  s.shownAt = now
  s.limitMs = limitMs
  s.placed = {}
  s.placedBy = {}
  s.bounce = {}
  s.completedAt = null
  s.bonusAwarded = false
}

export type PlaceResult = 'placed' | 'wrong' | 'ignored'

export function place(
  s: PuzzleState,
  playerId: string,
  piece: number,
  cell: number,
  now: number,
): PlaceResult {
  const puzzle = s.puzzles[s.index]
  if (!puzzle || s.shownAt === 0 || s.completedAt !== null) return 'ignored'
  if (!s.hands[playerId]?.includes(piece)) return 'ignored'
  if (!Number.isInteger(cell) || cell < 0 || cell >= puzzle.pieces.length) return 'ignored'
  if (Object.values(s.placed).includes(piece)) return 'ignored'
  if (puzzle.pieces[piece] !== cell || s.placed[cell] !== undefined) {
    s.bounce[playerId] = { piece, at: now }
    return 'wrong'
  }
  s.placed[cell] = piece
  s.placedBy[cell] = playerId
  if (Object.keys(s.placed).length === puzzle.pieces.length) s.completedAt = now
  return 'placed'
}

export function isComplete(s: PuzzleState): boolean {
  return s.completedAt !== null
}

export interface ScoreOutput {
  events: ScoreEvent[]
  log: Omit<AnswerLogEntry, 'roundIndex' | 'modeId'>[]
}

/** +100 per piece placed, plus 1000 × remaining time fraction for everyone if completed. */
export function scorePuzzle(
  s: PuzzleState,
  participants: readonly string[],
  now: number,
): ScoreOutput {
  const puzzle = s.puzzles[s.index]
  const out: ScoreOutput = { events: [], log: [] }
  if (!puzzle || s.bonusAwarded) return out
  s.bonusAwarded = true
  const perPlayer: Record<string, number> = {}
  for (const by of Object.values(s.placedBy)) perPlayer[by] = (perPlayer[by] ?? 0) + 1
  const remaining =
    s.completedAt !== null && s.limitMs > 0
      ? Math.max(0, 1 - (s.completedAt - s.shownAt) / s.limitMs)
      : 0
  const bonus = Math.round((TEAM_BONUS * remaining) / 10) * 10
  for (const id of new Set([...participants, ...Object.keys(s.hands)])) {
    const placedPoints = (perPlayer[id] ?? 0) * PIECE_POINTS
    if (placedPoints > 0)
      out.events.push({
        playerId: id,
        points: placedPoints,
        reason: 'pieces',
        itemId: puzzle.itemId,
      })
    if (bonus > 0)
      out.events.push({ playerId: id, points: bonus, reason: 'team', itemId: puzzle.itemId })
    out.log.push({
      itemId: puzzle.itemId,
      playerId: id,
      answer: perPlayer[id] ?? 0,
      correct: null,
      fraction: Object.keys(s.placed).length / puzzle.pieces.length,
      elapsedMs: s.completedAt !== null ? s.completedAt - s.shownAt : null,
      points: placedPoints + bonus,
      at: now,
    })
  }
  return out
}

export interface PuzzleView {
  index: number
  total: number
  slide: number
  aspect: number
  cols: number
  rows: number
  /** cell → piece's cell (= cell) once placed; only placed cells are listed. */
  placed: number[]
  pieceCount: number
  complete: boolean
  explanation: string | null
}

export function publicView(s: PuzzleState, phase: string): PuzzleView | null {
  const puzzle = s.puzzles[s.index]
  if (!puzzle) return null
  return {
    index: s.index,
    total: s.puzzles.length,
    slide: puzzle.slide,
    aspect: puzzle.aspect,
    cols: puzzle.cols,
    rows: puzzle.rows,
    placed: Object.keys(s.placed).map(Number),
    pieceCount: puzzle.pieces.length,
    complete: s.completedAt !== null,
    explanation: phase === 'reveal' ? puzzle.explanation : null,
  }
}

export interface PuzzlePrivate {
  index: number
  /** Pieces in hand: the piece id and the cell whose image it shows (needed to draw the crop). */
  hand: { piece: number; crop: number; placed: boolean }[]
  bounce: { piece: number; at: number } | null
  placedByMe: number
}

export function privateView(s: PuzzleState, _phase: string, playerId: string): PuzzlePrivate {
  const puzzle = s.puzzles[s.index]
  const placedPieces = new Set(Object.values(s.placed))
  return {
    index: s.index,
    hand: (s.hands[playerId] ?? []).map((piece) => ({
      piece,
      crop: puzzle?.pieces[piece] ?? 0,
      placed: placedPieces.has(piece),
    })),
    bounce: s.bounce[playerId] ?? null,
    placedByMe: Object.values(s.placedBy).filter((id) => id === playerId).length,
  }
}
