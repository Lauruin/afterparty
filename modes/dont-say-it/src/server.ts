import {
  connectedIds,
  GUESS_MAX_LENGTH,
  type ModePhaseDef,
  type ModeServer,
  scaled,
  shiftLimit,
} from '@afterparty/engine'
import { z } from 'zod'
import {
  buzz,
  createState,
  type DontState,
  EXPLAIN_MS,
  explainDone,
  guess,
  privateView,
  publicView,
  READY_MS,
  REVEAL_MS,
  scoreTurn,
  startExplain,
  startReady,
} from './logic.ts'
import { meta } from './meta.ts'

const guessSchema = z.object({ text: z.string().max(GUESS_MAX_LENGTH * 4) })

export const dontSayIt: ModeServer<DontState> = {
  meta,
  createState: (ctx) => createState(ctx.items, Math.max(1, connectedIds(ctx).length)),
  phases(ctx, s) {
    // Read when the phase starts: the pace can change during the round (D92).
    const explainMs = () => scaled(EXPLAIN_MS, ctx.settings)
    const phases: ModePhaseDef<DontState>[] = []
    s.tasks.forEach((_, i) => {
      phases.push(
        {
          id: 'ready',
          durationMs: () => READY_MS,
          onEnter: (c, st) => startReady(st, i, connectedIds(c), c.rng),
        },
        {
          id: 'explain',
          durationMs: explainMs,
          canEndEarly: (c, st) => explainDone(st, connectedIds(c)),
          onEnter: (c, st) => startExplain(st, c.now(), explainMs()),
          onExit: (c, st) => {
            const out = scoreTurn(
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
    if (type !== 'guess' || phaseId !== 'explain') return
    const p = guessSchema.safeParse(data)
    if (!p.success) return
    if (guess(s, playerId, p.data.text, ctx.now()) === 'correct') {
      const name = ctx.players().find((x) => x.id === playerId)?.name ?? ''
      ctx.sendHost('dont-say-it:solved', { name })
    }
  },
  onHostAction(_ctx, s, action, phaseId) {
    if (action.type === 'buzz' && phaseId === 'explain') buzz(s)
  },
  onTimerChange(_ctx, s, phaseId, change) {
    if (phaseId === 'explain' && s.turn) s.turn.limitMs = shiftLimit(s.turn.limitMs, change)
  },
  publicView: (_ctx, s, phaseId) => publicView(s, phaseId),
  privateView: (_ctx, s, phaseId, playerId) => privateView(s, phaseId, playerId),
}

export default dontSayIt
