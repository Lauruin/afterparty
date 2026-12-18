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
  ORDER_MS,
  type OrderState,
  openOrder,
  privateView,
  publicView,
  READ_MS,
  REVEAL_MS,
  scoreTask,
  setOrder,
  startTask,
} from './logic.ts'
import { meta } from './meta.ts'

const orderSchema = z.object({
  order: z.array(z.int().min(0).max(10)).max(10),
  submit: z.boolean(),
})

export const putInOrder: ModeServer<OrderState> = {
  meta,
  createState: (ctx) => createState(ctx.items, ctx.rng),
  phases(ctx, s) {
    // Read when the phase starts: the pace can change during the round (D92).
    const orderMs = () => scaled(ORDER_MS, ctx.settings)
    const phases: ModePhaseDef<OrderState>[] = []
    s.tasks.forEach((_, i) => {
      phases.push(
        { id: 'read', durationMs: () => READ_MS, onEnter: (_c, st) => startTask(st, i) },
        {
          id: 'order',
          durationMs: orderMs,
          canEndEarly: (c, st) => allSubmitted(st, connectedIds(c)),
          onEnter: (c, st) => openOrder(st, c.now(), orderMs()),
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
    if (type !== 'order' || phaseId !== 'order') return
    const p = orderSchema.safeParse(data)
    if (p.success) setOrder(s, playerId, p.data.order, p.data.submit, ctx.now())
  },
  onTimerChange(_ctx, s, phaseId, change) {
    if (phaseId === 'order') s.limitMs = shiftLimit(s.limitMs, change)
  },
  publicView: (_ctx, s, phaseId) => publicView(s, phaseId),
  privateView: (_ctx, s, phaseId, playerId) => privateView(s, phaseId, playerId),
}

export default putInOrder
