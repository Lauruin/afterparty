import {
  connectedIds,
  type ModePhaseDef,
  type ModeServer,
  scaled,
  shiftLimit,
} from '@afterparty/engine'
import { z } from 'zod'
import {
  allPicked,
  createState,
  LOOK_MS,
  pick,
  privateView,
  publicView,
  REVEAL_MS,
  type SpotState,
  SUPPORTED_POWER_UPS,
  scoreTask,
  startTask,
} from './logic.ts'
import { meta } from './meta.ts'

const pickSchema = z.object({ mark: z.int().min(0).max(4) })

export const spotTheMistake: ModeServer<SpotState> = {
  meta,
  createState: (ctx) => createState(ctx.items, ctx.pack, ctx.rng, ctx.powerUps),
  phases(ctx, s) {
    // Read when the phase starts: the pace can change during the round (D92).
    const lookMs = () => scaled(LOOK_MS, ctx.settings)
    const phases: ModePhaseDef<SpotState>[] = []
    s.tasks.forEach((_, i) => {
      phases.push(
        {
          id: 'look',
          durationMs: lookMs,
          canEndEarly: (c, st) => allPicked(st, connectedIds(c)),
          onEnter: (c, st) => startTask(st, i, c.now(), lookMs()),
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
    if (type !== 'pick' || phaseId !== 'look') return
    const p = pickSchema.safeParse(data)
    if (p.success) pick(s, playerId, p.data.mark, ctx.now())
  },
  onTimerChange(_ctx, s, phaseId, change) {
    if (phaseId === 'look') s.limitMs = shiftLimit(s.limitMs, change)
  },
  publicView: (_ctx, s, phaseId) => publicView(s, phaseId),
  privateView: (_ctx, s, phaseId, playerId) => privateView(s, phaseId, playerId),
  powerUps: () => SUPPORTED_POWER_UPS,
}

export default spotTheMistake
