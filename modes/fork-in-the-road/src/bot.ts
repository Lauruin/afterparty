import { type BotFactory, botChoice, botDelay, toQuestion } from '@afterparty/engine'
import type { ForkPrivate, ForkView } from './logic.ts'

/** Takes the shortcut 30% of the time; answers like the pop-quiz bot. */
export const createBot: BotFactory = (ctx) => {
  let decidedFork = -1
  let answeredFork = -1
  return {
    update({ phase, view, priv }) {
      const v = view as ForkView | null
      const p = priv as ForkPrivate | null
      if (!v) return
      if (phase === 'risk' && decidedFork !== v.fork) {
        decidedFork = v.fork
        const take = ctx.rng.next() < 0.3
        ctx.later(botDelay(ctx.rng, 800, 3000), () => ctx.send('risk', { take }))
        return
      }
      if (phase !== 'choose' || answeredFork === v.fork || !v.question || p?.choice != null) return
      if (p && p.fork !== v.fork) return
      answeredFork = v.fork
      const q = p?.shortcutQuestion ?? v.question
      const item = ctx.pack?.items.find((i) => i.id === q.itemId)
      const full = item ? toQuestion(item) : null
      const n = q.options.length
      const choice = full
        ? botChoice(ctx.rng, ctx.accuracy, full.correctIndex, n)
        : ctx.rng.int(0, n - 1)
      ctx.later(botDelay(ctx.rng, 2000, 12_000), () => ctx.send('answer', { choice }))
    },
  }
}

export default createBot
