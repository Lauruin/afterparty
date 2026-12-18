import { type BotFactory, botDelay } from '@afterparty/engine'
import type { FakePrivate, FakeView } from './logic.ts'

const LIES = ['seven', 'blue', 'the moon', 'forty-two', 'a spoon', 'never', 'twelve', 'gravity']

/** Writes a random lie, then picks the truth with probability `accuracy` (it reads the pack). */
export const createBot: BotFactory = (ctx) => {
  let wrote = -1
  let chose = -1
  return {
    update({ phase, view, priv }) {
      const v = view as FakeView | null
      const p = priv as FakePrivate | null
      if (!v) return
      if (phase === 'write' && wrote !== v.index) {
        wrote = v.index
        const text = `${ctx.rng.pick(LIES)} ${ctx.rng.int(1, 99)}`
        ctx.later(botDelay(ctx.rng, 3000, 20_000), () => ctx.send('write', { text }))
      }
      if (phase === 'choose' && chose !== v.index && p?.options && p.options.length > 0) {
        chose = v.index
        const item = ctx.pack?.items.find((i) => i.type === 'bluff' && i.prompt === v.prompt)
        const truth =
          item?.type === 'bluff' ? p.options.find((o) => o.text === item.answer) : undefined
        const pick = truth && ctx.rng.next() < ctx.accuracy ? truth : ctx.rng.pick(p.options)
        ctx.later(botDelay(ctx.rng, 3000, 15_000), () => ctx.send('choose', { option: pick.id }))
      }
    },
  }
}

export default createBot
