import {
  connectedIds,
  type ModePhaseDef,
  type ModeServer,
  scaled,
  shiftLimit,
} from '@afterparty/engine'
import { z } from 'zod'
import {
  BUILD_MS,
  createState,
  deal,
  dealLate,
  isComplete,
  type PuzzleState,
  place,
  privateView,
  publicView,
  REVEAL_MS,
  scorePuzzle,
  startPuzzle,
} from './logic.ts'
import { meta } from './meta.ts'

const placeSchema = z.object({ piece: z.int().min(0).max(63), cell: z.int().min(0).max(63) })

export const pieceTogether: ModeServer<PuzzleState> = {
  meta,
  createState: (ctx) => createState(ctx.items, ctx.pack, ctx.rng),
  phases(ctx, s) {
    // Read when the phase starts: the pace can change during the round (D92).
    const buildMs = () => scaled(BUILD_MS, ctx.settings)
    const phases: ModePhaseDef<PuzzleState>[] = []
    s.puzzles.forEach((_, i) => {
      phases.push(
        {
          id: 'build',
          durationMs: buildMs,
          canEndEarly: (_c, st) => isComplete(st),
          onEnter: (c, st) => {
            startPuzzle(st, i, c.now(), buildMs())
            deal(st, connectedIds(c), c.rng)
          },
          onExit: (c, st) => {
            const out = scorePuzzle(
              st,
              c.players().map((p) => p.id),
              c.now(),
            )
            for (const e of out.events) c.award(e)
            for (const l of out.log) c.log(l)
          },
        },
        { id: 'reveal', durationMs: () => REVEAL_MS },
      )
    })
    return phases
  },
  onMessage(ctx, s, playerId, type, data, phaseId) {
    if (type !== 'place' || phaseId !== 'build') return
    const p = placeSchema.safeParse(data)
    if (!p.success) return
    const r = place(s, playerId, p.data.piece, p.data.cell, ctx.now())
    if (r === 'wrong') ctx.toast('mode.piece-together.bounce', {}, playerId)
  },
  onTimerChange(_ctx, s, phaseId, change) {
    if (phaseId === 'build') s.limitMs = shiftLimit(s.limitMs, change)
  },
  publicView: (_ctx, s, phaseId) => publicView(s, phaseId),
  privateView: (_ctx, s, phaseId, playerId) => privateView(s, phaseId, playerId),
  onPlayerJoin: (ctx, s, playerId) => dealLate(s, playerId, ctx.rng),
}

export default pieceTogether
