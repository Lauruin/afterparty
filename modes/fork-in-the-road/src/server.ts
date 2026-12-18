import {
  connectedIds,
  type ModePhaseDef,
  type ModeServer,
  scaled,
  shiftLimit,
} from '@afterparty/engine'
import { z } from 'zod'
import {
  APPROACH_MS,
  allChosen,
  allDecided,
  CHOOSE_MS,
  COLLAPSE_MS,
  createState,
  decideRisk,
  ensureRunners,
  FINISH_MS,
  type ForkState,
  finishRun,
  hasRisk,
  openChoices,
  privateView,
  publicView,
  REVEAL_MS,
  RISK_MS,
  resolveFork,
  startFork,
  submitChoice,
} from './logic.ts'
import { meta } from './meta.ts'

const answerSchema = z.object({ choice: z.int().min(0).max(3) })
const riskSchema = z.object({ take: z.boolean() })

export const forkInTheRoad: ModeServer<ForkState> = {
  meta,
  createState(ctx) {
    const s = createState(ctx.items)
    ensureRunners(
      s,
      ctx.players().map((p) => p.id),
    )
    return s
  },
  phases(ctx, s) {
    // Read when the phase starts: the pace can change during the round (D92).
    const choose = () => scaled(CHOOSE_MS, ctx.settings)
    const phases: ModePhaseDef<ForkState>[] = []
    s.forks.forEach((_, i) => {
      phases.push(
        {
          id: 'risk',
          durationMs: (_c, st) => (hasRisk(st, i) ? RISK_MS : 0),
          canEndEarly: (c, st) => allDecided(st, connectedIds(c)),
          onEnter: (_c, st) => startFork(st, i),
        },
        {
          id: 'approach',
          durationMs: () => APPROACH_MS,
          onEnter: (_c, st) => {
            if (st.index !== i) startFork(st, i)
          },
        },
        {
          id: 'choose',
          durationMs: choose,
          canEndEarly: (c, st) => allChosen(st, connectedIds(c)),
          onEnter: (c, st) => openChoices(st, c.now(), choose()),
          onExit: (c, st) => {
            const out = resolveFork(
              st,
              c.players().map((p) => p.id),
              c.now(),
            )
            for (const e of out.events) c.award(e)
            for (const l of out.log) c.log(l)
          },
        },
        { id: 'collapse', durationMs: () => COLLAPSE_MS },
        { id: 'reveal', durationMs: () => REVEAL_MS },
      )
    })
    phases.push({
      id: 'finish',
      durationMs: () => FINISH_MS,
      onEnter: (c, st) => {
        for (const e of finishRun(st)) c.award(e)
      },
    })
    return phases
  },
  onMessage(ctx, s, playerId, type, data, phaseId) {
    if (type === 'risk' && phaseId === 'risk') {
      const p = riskSchema.safeParse(data)
      if (p.success) decideRisk(s, playerId, p.data.take)
      return
    }
    if (type === 'answer' && phaseId === 'choose') {
      const p = answerSchema.safeParse(data)
      if (p.success) submitChoice(s, playerId, p.data.choice, ctx.now())
    }
  },
  onTimerChange(_ctx, s, phaseId, change) {
    if (phaseId === 'choose') s.limitMs = shiftLimit(s.limitMs, change)
  },
  publicView: (_ctx, s, phaseId) => publicView(s, phaseId),
  privateView: (_ctx, s, phaseId, playerId) => privateView(s, phaseId, playerId),
  onPlayerJoin(_ctx, s, playerId) {
    ensureRunners(s, [playerId])
  },
}

export default forkInTheRoad
