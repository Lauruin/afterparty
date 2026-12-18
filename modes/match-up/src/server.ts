import {
  connectedIds,
  type ModePhaseDef,
  type ModeServer,
  scaled,
  shiftLimit,
} from '@afterparty/engine'
import { z } from 'zod'
import {
  allSubmitted,
  createState,
  MATCH_MS,
  type MatchState,
  privateView,
  publicView,
  REVEAL_MS,
  scoreTask,
  setPairs,
  startTask,
} from './logic.ts'
import { meta } from './meta.ts'

const pairsSchema = z.object({
  pairs: z.array(z.int().min(0).max(10).nullable()).max(10),
  submit: z.boolean(),
})

export const matchUp: ModeServer<MatchState> = {
  meta,
  createState: (ctx) => createState(ctx.items, ctx.rng),
  phases(ctx, s) {
    // Read when the phase starts: the pace can change during the round (D92).
    const matchMs = () => scaled(MATCH_MS, ctx.settings)
    const phases: ModePhaseDef<MatchState>[] = []
    s.tasks.forEach((_, i) => {
      phases.push(
        {
          id: 'match',
          durationMs: matchMs,
          canEndEarly: (c, st) => allSubmitted(st, connectedIds(c)),
          onEnter: (c, st) => startTask(st, i, c.now(), matchMs()),
          onExit: (c, st) => {
            const out = scoreTask(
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
    if (type !== 'pairs' || phaseId !== 'match') return
    const p = pairsSchema.safeParse(data)
    if (p.success) setPairs(s, playerId, p.data.pairs, p.data.submit, ctx.now())
  },
  onTimerChange(_ctx, s, phaseId, change) {
    if (phaseId === 'match') s.limitMs = shiftLimit(s.limitMs, change)
  },
  publicView: (_ctx, s, phaseId) => publicView(s, phaseId),
  privateView: (_ctx, s, phaseId, playerId) => privateView(s, phaseId, playerId),
}

export default matchUp
