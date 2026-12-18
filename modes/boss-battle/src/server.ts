import {
  connectedIds,
  type ModePhaseDef,
  type ModeServer,
  scaled,
  shiftLimit,
} from '@afterparty/engine'
import { z } from 'zod'
import {
  ANSWER_MS,
  ATTACK_MS,
  addPlayer,
  allAnswered,
  type BossState,
  closeAnswers,
  createState,
  hasQte,
  isOver,
  OUTRO_MS,
  openAnswers,
  privateView,
  publicView,
  QTE_MS,
  RESOLVE_MS,
  resolveItem,
  startItem,
  startQte,
  submitAnswer,
  tapQte,
} from './logic.ts'
import { meta } from './meta.ts'

const answerSchema = z.object({ choice: z.int().min(0).max(3) })

export const bossBattle: ModeServer<BossState> = {
  meta,
  createState: (ctx) =>
    createState(
      ctx.items,
      ctx
        .players()
        .filter((p) => p.connected)
        .map((p) => p.id),
      { qteEnabled: ctx.settings.qteEnabled, pack: ctx.pack },
    ),
  phases(ctx, s) {
    // Read when the phase starts: the pace can change during the round (D92).
    const answerMs = () => scaled(ANSWER_MS, ctx.settings)
    const phases: ModePhaseDef<BossState>[] = []
    s.questions.forEach((_, i) => {
      phases.push(
        {
          id: 'attack',
          durationMs: (_c, st) => (isOver(st) ? 0 : ATTACK_MS),
          onEnter: (_c, st) => {
            if (!isOver(st)) startItem(st, i)
          },
        },
        {
          id: 'answer',
          durationMs: (_c, st) => (isOver(st) ? 0 : answerMs()),
          canEndEarly: (c, st) => allAnswered(st, connectedIds(c)),
          onEnter: (c, st) => openAnswers(st, c.now(), answerMs()),
          onExit: (_c, st) => {
            if (!isOver(st)) closeAnswers(st)
          },
        },
        {
          id: 'qte',
          durationMs: (_c, st) => (!isOver(st) && hasQte(st) ? QTE_MS : 0),
          onEnter: (c, st) => startQte(st, c.now()),
        },
        {
          id: 'resolve',
          // onEnter runs first: the item was resolved here unless the boss was already defeated.
          durationMs: (_c, st) => (st.index === i && st.outcome ? RESOLVE_MS : 0),
          onEnter: (c, st) => {
            if (isOver(st) || st.index !== i) return
            const out = resolveItem(st, c.now())
            for (const e of out.events) c.award(e)
            for (const l of out.log) c.log(l)
          },
        },
      )
    })
    phases.push({ id: 'outro', durationMs: () => OUTRO_MS })
    return phases
  },
  onMessage(ctx, s, playerId, type, data, phaseId) {
    if (type === 'answer' && phaseId === 'answer') {
      const p = answerSchema.safeParse(data)
      if (p.success) submitAnswer(s, playerId, p.data.choice, ctx.now())
      return
    }
    if (type === 'tap' && phaseId === 'qte') tapQte(s, playerId, ctx.now())
  },
  onTimerChange(_ctx, s, phaseId, change) {
    if (phaseId === 'answer') s.limitMs = shiftLimit(s.limitMs, change)
  },
  publicView: (ctx, s, phaseId) => publicView(s, phaseId, connectedIds(ctx).length),
  privateView: (_ctx, s, phaseId, playerId) => privateView(s, phaseId, playerId),
  onPlayerJoin: (_ctx, s, playerId) => addPlayer(s, playerId),
}

export default bossBattle
