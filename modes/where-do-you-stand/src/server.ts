import {
  connectedIds,
  type ModePhaseDef,
  type ModeServer,
  scaled,
  shiftLimit,
} from '@afterparty/engine'
import { z } from 'zod'
import {
  allLocked,
  createState,
  logTask,
  PLACE_MS,
  place,
  privateView,
  publicView,
  type StandState,
  startTask,
} from './logic.ts'
import { meta } from './meta.ts'

/** `show` waits for host:next, but moves on after this long so a forgotten session continues. */
export const SHOW_MAX_MS = 120_000

const placeSchema = z.object({ value: z.number().min(0).max(100), lock: z.boolean() })

export const whereDoYouStand: ModeServer<StandState> = {
  meta,
  createState: (ctx) => createState(ctx.items),
  phases(ctx, s) {
    // Read when the phase starts: the pace can change during the round (D92).
    const placeMs = () => scaled(PLACE_MS, ctx.settings)
    const phases: ModePhaseDef<StandState>[] = []
    s.tasks.forEach((_, i) => {
      phases.push(
        {
          id: 'place',
          durationMs: placeMs,
          canEndEarly: (c, st) => allLocked(st, connectedIds(c)),
          onEnter: (c, st) => startTask(st, i, c.now(), placeMs()),
          onExit: (c, st) => {
            for (const l of logTask(
              st,
              c.players().map((p) => p.id),
              c.now(),
            ))
              c.log(l)
          },
        },
        { id: 'show', durationMs: () => SHOW_MAX_MS },
      )
    })
    return phases
  },
  onMessage(ctx, s, playerId, type, data, phaseId) {
    if (type !== 'place' || phaseId !== 'place') return
    const p = placeSchema.safeParse(data)
    if (p.success) place(s, playerId, p.data.value, p.data.lock, ctx.now())
  },
  onTimerChange(_ctx, s, phaseId, change) {
    if (phaseId === 'place') s.limitMs = shiftLimit(s.limitMs, change)
  },
  publicView: (_ctx, s, phaseId) => publicView(s, phaseId),
  privateView: (_ctx, s, phaseId, playerId) => privateView(s, phaseId, playerId),
}

export default whereDoYouStand
