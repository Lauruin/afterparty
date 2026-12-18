import {
  connectedIds,
  type ModePhaseDef,
  type ModeServer,
  scaled,
  shiftLimit,
} from '@afterparty/engine'
import { z } from 'zod'
import {
  ASSIGN_MS,
  allSubmitted,
  assign,
  createState,
  type LabelState,
  openAssign,
  privateView,
  publicView,
  REVEAL_MS,
  STUDY_MS,
  scoreTask,
  startTask,
  submit,
} from './logic.ts'
import { meta } from './meta.ts'

const assignSchema = z.object({
  slot: z.int().min(0).max(10),
  chip: z.int().min(0).max(20).nullable(),
})

export const labelIt: ModeServer<LabelState> = {
  meta,
  createState: (ctx) => createState(ctx.items, ctx.pack, ctx.rng),
  phases(ctx, s) {
    // Read when the phase starts: the pace can change during the round (D92).
    const assignMs = () => scaled(ASSIGN_MS, ctx.settings)
    const phases: ModePhaseDef<LabelState>[] = []
    s.tasks.forEach((_, i) => {
      phases.push(
        { id: 'study', durationMs: () => STUDY_MS, onEnter: (_c, st) => startTask(st, i) },
        {
          id: 'assign',
          durationMs: assignMs,
          canEndEarly: (c, st) => allSubmitted(st, connectedIds(c)),
          onEnter: (c, st) => openAssign(st, c.now(), assignMs()),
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
    if (phaseId !== 'assign') return
    if (type === 'assign') {
      const p = assignSchema.safeParse(data)
      if (p.success) assign(s, playerId, p.data.slot, p.data.chip)
    } else if (type === 'submit') {
      submit(s, playerId, ctx.now())
    }
  },
  onTimerChange(_ctx, s, phaseId, change) {
    if (phaseId === 'assign') s.limitMs = shiftLimit(s.limitMs, change)
  },
  publicView: (_ctx, s, phaseId) => publicView(s, phaseId),
  privateView: (_ctx, s, phaseId, playerId) => privateView(s, phaseId, playerId),
}

export default labelIt
