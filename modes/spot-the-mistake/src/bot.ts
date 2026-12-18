import { type BotFactory, botChoice, botDelay } from '@afterparty/engine'
import type { SpotPrivate, SpotView } from './logic.ts'

/** Finds the altered block with probability `accuracy` (it compares with the pack). */
export const createBot: BotFactory = (ctx) => {
  let done = -1
  return {
    update({ phase, view, priv }) {
      const v = view as SpotView | null
      const p = priv as SpotPrivate | null
      if (phase !== 'look' || !v || done === v.index || p?.mark != null) return
      done = v.index
      const page = ctx.pack?.ingest.pages.find((pg) => pg.index === v.slide)
      const target = v.marks.findIndex((m) => !page?.blocks.some((b) => b.text === m.text))
      const mark = botChoice(ctx.rng, ctx.accuracy, Math.max(0, target), v.marks.length)
      ctx.later(botDelay(ctx.rng, 4000, 18_000), () => ctx.send('pick', { mark }))
    },
  }
}

export default createBot
