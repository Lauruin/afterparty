import { type BotFactory, botDelay } from '@afterparty/engine'
import type { DontPrivate, DontView } from './logic.ts'

/** Guesses wrong a few times, then right with probability `accuracy` (it reads the pack). */
export const createBot: BotFactory = (ctx) => {
  let turn = -1
  return {
    update({ phase, view, priv }) {
      const v = view as DontView | null
      const p = priv as DontPrivate | null
      if (phase !== 'explain' || !v || turn === v.index || !p || p.role !== 'guesser') return
      turn = v.index
      const terms = ctx.pack?.items.filter((i) => i.type === 'term') ?? []
      const wrongs = terms.map((t) => (t.type === 'term' ? t.word : '')).filter(Boolean)
      for (let i = 0; i < 3; i++) {
        const w = wrongs.length > 0 ? ctx.rng.pick(wrongs) : 'thing'
        ctx.later(botDelay(ctx.rng, 3000, 30_000), () => ctx.send('guess', { text: w }))
      }
      if (ctx.rng.next() < ctx.accuracy && wrongs.length > 0) {
        // The bot does not know which term is current; it tries all of them once.
        for (const w of wrongs)
          ctx.later(botDelay(ctx.rng, 8000, 40_000), () => ctx.send('guess', { text: w }))
      }
    },
  }
}

export default createBot
