import {
  connectedIds,
  type ModePhaseDef,
  type ModeServer,
  scaled,
  shiftLimit,
} from '@afterparty/engine'
import { z } from 'zod'
import {
  allAnswered,
  allPicked,
  answerLimitMs,
  createState,
  LEADERBOARD_MS,
  openAnswers,
  type PopQuizState,
  pickConfidence,
  privateView,
  publicView,
  QUESTION_MS,
  revealMs,
  scoreItem,
  showLeaderboard,
  startItem,
  submitAnswer,
  supportedPowerUps,
  WAGER_MS,
} from './logic.ts'
import { meta } from './meta.ts'

const answerSchema = z.object({ choice: z.int().min(0).max(3) })
const confidenceSchema = z.object({ level: z.union([z.literal(1), z.literal(2), z.literal(3)]) })

export const popQuiz: ModeServer<PopQuizState> = {
  meta,
  createState: (ctx) => {
    const names = new Map(ctx.pack.pack.concepts.map((c) => [c.id, c.name]))
    return createState(ctx.items, {
      phoneText: ctx.settings.phoneAnswerText,
      // All-in (T6.3) in the session's final round.
      allIn: ctx.finalRound && ctx.settings.allIn,
      conceptName: (id) => names.get(id),
      powerUps: ctx.powerUps,
    })
  },
  phases(ctx, s) {
    const phases: ModePhaseDef<PopQuizState>[] = []
    // Read when the phase starts: the pace can change during the round (D92).
    const wagerMs = () => scaled(WAGER_MS, ctx.settings)
    s.questions.forEach((q, i) => {
      const limit = () => answerLimitMs(q, ctx.settings.timeScale)
      const start = (c: typeof ctx, st: PopQuizState) => startItem(st, i, c.rng)
      if (s.allIn)
        phases.push({
          id: 'wager',
          durationMs: wagerMs,
          canEndEarly: (c, st) => allPicked(st, connectedIds(c)),
          onEnter: start,
        })
      phases.push(
        {
          id: 'question',
          durationMs: () => QUESTION_MS,
          ...(s.allIn ? {} : { onEnter: start }),
        },
        {
          id: 'answer',
          durationMs: limit,
          canEndEarly: (c, st) => allAnswered(st, connectedIds(c)),
          onEnter: (c, st) => openAnswers(st, c.now(), limit()),
          onExit: (c, st) => {
            const out = scoreItem(
              st,
              c.players().map((p) => p.id),
              c.now(),
            )
            for (const e of out.events) c.award(e)
            for (const l of out.log) c.log(l)
          },
        },
        { id: 'reveal', durationMs: (_c, st) => revealMs(st) },
        { id: 'leaderboard', durationMs: (_c, st) => (showLeaderboard(st) ? LEADERBOARD_MS : 0) },
      )
    })
    return phases
  },
  onMessage(ctx, s, playerId, type, data, phaseId) {
    if (type === 'confidence' && phaseId === 'wager') {
      const parsed = confidenceSchema.safeParse(data)
      if (parsed.success) pickConfidence(s, playerId, parsed.data.level)
      return
    }
    if (type !== 'answer' || phaseId !== 'answer') return
    const parsed = answerSchema.safeParse(data)
    if (!parsed.success) return
    submitAnswer(s, playerId, parsed.data.choice, ctx.now())
  },
  onTimerChange(_ctx, s, phaseId, change) {
    if (phaseId === 'answer') s.limitMs = shiftLimit(s.limitMs, change)
  },
  publicView: (ctx, s, phaseId) => publicView(s, phaseId, connectedIds(ctx).length),
  privateView: (_ctx, s, phaseId, playerId) => privateView(s, phaseId, playerId),
  powerUps: supportedPowerUps,
}

export default popQuiz
