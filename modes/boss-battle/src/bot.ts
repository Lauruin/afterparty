import { type BotFactory, botChoice, botDelay, toQuestion } from '@afterparty/engine'
import type { BossPrivate, BossView } from './logic.ts'

/** Answers like the pop-quiz bot; in the timing game it hits green with probability `accuracy`. */
export const createBot: BotFactory = (ctx) => {
  let answered = -1
  let tapped = -1
  return {
    update({ phase, view, priv }) {
      const v = view as BossView | null
      const p = priv as BossPrivate | null
      if (!v?.question) return
      if (phase === 'answer' && answered !== v.index && p?.choice == null) {
        answered = v.index
        const item = ctx.pack?.items.find((i) => i.id === v.question?.itemId)
        const q = item ? toQuestion(item) : null
        const n = v.question.options.length
        const choice = q
          ? botChoice(ctx.rng, ctx.accuracy, q.correctIndex, n)
          : ctx.rng.int(0, n - 1)
        ctx.later(botDelay(ctx.rng, 2000, 12_000), () => ctx.send('answer', { choice }))
      }
      if (phase === 'qte' && p?.qte && tapped !== v.index) {
        tapped = v.index
        const { startAt, periodMs } = p.qte
        // Same machine as the server in playtests: Date.now() is close enough to server time.
        const target =
          startAt + periodMs * 0.5 + (ctx.rng.next() < ctx.accuracy ? 0 : periodMs * 0.3)
        ctx.later(Math.max(0, target - Date.now()), () => ctx.send('tap', {}))
      }
    },
  }
}

export default createBot
