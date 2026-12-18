import { type BotFactory, botDelay } from '@afterparty/engine'
import type { PuzzlePrivate, PuzzleView } from './logic.ts'

/** Places its pieces one by one; with probability 1 - accuracy it first tries a wrong cell. */
export const createBot: BotFactory = (ctx) => {
  const tried = new Set<string>()
  return {
    update({ phase, view, priv }) {
      const v = view as PuzzleView | null
      const p = priv as PuzzlePrivate | null
      if (phase !== 'build' || !v || !p || p.index !== v.index) return
      let t = botDelay(ctx.rng, 2000, 6000)
      for (const h of p.hand) {
        const key = `${v.index}:${h.piece}`
        if (h.placed || tried.has(key)) continue
        tried.add(key)
        if (ctx.rng.next() > ctx.accuracy) {
          const wrong = (h.crop + 1) % v.pieceCount
          ctx.later(t, () => ctx.send('place', { piece: h.piece, cell: wrong }))
          t += botDelay(ctx.rng, 1500, 4000)
        }
        ctx.later(t, () => ctx.send('place', { piece: h.piece, cell: h.crop }))
        t += botDelay(ctx.rng, 2000, 6000)
      }
    },
  }
}

export default createBot
