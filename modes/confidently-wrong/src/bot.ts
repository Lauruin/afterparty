import { type BotFactory, botDelay } from '@afterparty/engine'
import type { WrongPrivate, WrongView } from './logic.ts'

/** Writes a reworked seed (or a silly take), then votes for a random entry. */
export const createBot: BotFactory = (ctx) => {
  let wrote = -1
  let voted = -1
  return {
    update({ phase, view, priv }) {
      const v = view as WrongView | null
      const p = priv as WrongPrivate | null
      if (!v) return
      if (phase === 'write' && wrote !== v.index && p) {
        wrote = v.index
        const base = p.seeds && p.seeds.length > 0 ? ctx.rng.pick(p.seeds) : 'Because of magnets'
        const text = `${base} ${ctx.rng.pick(['obviously', 'for sure', 'trust me', ''])}`.trim()
        ctx.later(botDelay(ctx.rng, 4000, 30_000), () => ctx.send('write', { text }))
      }
      if (phase === 'vote' && voted !== v.index && p?.ballot && p.ballot.length > 0) {
        voted = v.index
        const pick = ctx.rng.pick(p.ballot)
        ctx.later(botDelay(ctx.rng, 3000, 15_000), () => ctx.send('vote', { entry: pick.id }))
      }
    },
  }
}

export default createBot
