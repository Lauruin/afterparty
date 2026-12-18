import { type BotFactory, botChoice, botDelay, toQuestion } from '@afterparty/engine'
import type { PopQuizPrivate, PopQuizView } from './logic.ts'

/**
 * Answers correctly with probability `accuracy` after 2 to 12 s (game-modes.md#pop-quiz); in an
 * all-in round it picks a random confidence first; with fifty-fifty it never taps a hidden option.
 */
export const createBot: BotFactory = (ctx) => {
  let answeredIndex = -1
  let wageredIndex = -1
  return {
    update({ phase, view, priv }) {
      const v = view as PopQuizView | null
      const p = priv as PopQuizPrivate | null
      if (phase === 'wager' && v && wageredIndex !== v.index) {
        wageredIndex = v.index
        const level = ctx.rng.int(1, 3)
        ctx.later(botDelay(ctx.rng, 500, 4000), () => ctx.send('confidence', { level }))
        return
      }
      if (phase !== 'answer' || !v?.question) return
      if (answeredIndex === v.index || p?.choice != null) return
      answeredIndex = v.index
      const item = ctx.pack?.items.find((i) => i.id === v.question?.itemId)
      const q = item ? toQuestion(item) : null
      const n = v.question.options.length
      let choice = q ? botChoice(ctx.rng, ctx.accuracy, q.correctIndex, n) : ctx.rng.int(0, n - 1)
      const removed = p?.index === v.index ? (p.removed ?? []) : []
      if (removed.includes(choice)) {
        const left = Array.from({ length: n }, (_, i) => i).filter((i) => !removed.includes(i))
        choice = ctx.rng.pick(left)
      }
      const limit = v.question.kind === 'truefalse' ? 10_000 : 12_000
      ctx.later(botDelay(ctx.rng, 2000, limit), () => ctx.send('answer', { choice }))
    },
  }
}

export default createBot
