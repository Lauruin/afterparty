import { type BotFactory, botDelay } from '@afterparty/engine'
import type { MatchView } from './logic.ts'

/** Matches each pair correctly with probability `accuracy` (it reads the pack), then submits. */
export const createBot: BotFactory = (ctx) => {
  let done = -1
  return {
    update({ phase, view }) {
      const v = view as MatchView | null
      if (phase !== 'match' || !v || done === v.index) return
      done = v.index
      const item = ctx.pack?.items.find((i) => i.type === 'matching' && i.prompt === v.prompt)
      const free = ctx.rng.shuffle(v.rights.map((_, i) => i))
      const pairs = v.lefts.map((left) => {
        const right =
          item?.type === 'matching' ? item.pairs.find((p) => p.left === left)?.right : undefined
        const correct = right === undefined ? -1 : v.rights.indexOf(right)
        if (correct >= 0 && ctx.rng.next() < ctx.accuracy && free.includes(correct)) {
          free.splice(free.indexOf(correct), 1)
          return correct
        }
        return free.shift() ?? null
      })
      ctx.later(botDelay(ctx.rng, 6000, 25_000), () => ctx.send('pairs', { pairs, submit: true }))
    },
  }
}

export default createBot
