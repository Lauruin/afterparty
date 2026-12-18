import { type BotFactory, botDelay } from '@afterparty/engine'
import type { StandView } from './logic.ts'

/** Places a random opinion and locks it. */
export const createBot: BotFactory = (ctx) => {
  let done = -1
  return {
    update({ phase, view }) {
      const v = view as StandView | null
      if (phase !== 'place' || !v || done === v.index) return
      done = v.index
      const value = ctx.rng.int(0, 100)
      ctx.later(botDelay(ctx.rng, 2000, 12_000), () => ctx.send('place', { value, lock: true }))
    },
  }
}

export default createBot
