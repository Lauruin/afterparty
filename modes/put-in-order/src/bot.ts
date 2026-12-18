import { type BotFactory, botDelay } from '@afterparty/engine'
import type { OrderPrivate, OrderView } from './logic.ts'

/** Orders the cards correctly with probability `accuracy`, otherwise swaps two neighbours. */
export const createBot: BotFactory = (ctx) => {
  let done = -1
  return {
    update({ phase, view, priv }) {
      const v = view as OrderView | null
      const p = priv as OrderPrivate | null
      if (phase !== 'order' || !v || done === v.index || p?.submitted) return
      done = v.index
      const item = ctx.pack?.items.find((i) => i.type === 'ordering' && i.prompt === v.prompt)
      const steps = item?.type === 'ordering' ? item.steps : null
      let order = steps
        ? steps.map((st) => v.cards.indexOf(st))
        : ctx.rng.shuffle(v.cards.map((_, i) => i))
      if (ctx.rng.next() > ctx.accuracy && order.length > 1) {
        const i = ctx.rng.int(0, order.length - 2)
        order = [...order]
        const tmp = order[i] as number
        order[i] = order[i + 1] as number
        order[i + 1] = tmp
      }
      ctx.later(botDelay(ctx.rng, 5000, 20_000), () => ctx.send('order', { order, submit: true }))
    },
  }
}

export default createBot
