import { type BotFactory, botDelay } from '@afterparty/engine'
import type { SketchPrivate, SketchView } from './logic.ts'

/**
 * Drawer: picks the first term and scribbles a few strokes. Guesser: tries terms from the pack;
 * with probability `accuracy` it eventually tries all of them (one is right).
 */
export const createBot: BotFactory = (ctx) => {
  let picked = -1
  let drew = -1
  let guessed = -1
  return {
    update({ phase, view, priv }) {
      const v = view as SketchView | null
      const p = priv as SketchPrivate | null
      if (!v || !p || p.index !== v.index) return
      if (p.role === 'drawer') {
        if (phase === 'pick' && picked !== v.index && p.options) {
          picked = v.index
          ctx.later(botDelay(ctx.rng, 1000, 4000), () => ctx.send('pick', { option: 0 }))
        }
        if (phase === 'draw' && drew !== v.index) {
          drew = v.index
          for (let s = 0; s < 5; s++) {
            const pts: number[] = []
            let x = ctx.rng.int(100, 900)
            let y = ctx.rng.int(100, 900)
            for (let i = 0; i < 20; i++) {
              x = Math.min(1000, Math.max(0, x + ctx.rng.int(-40, 40)))
              y = Math.min(1000, Math.max(0, y + ctx.rng.int(-40, 40)))
              pts.push(x, y)
            }
            ctx.later(1000 + s * 1500, () =>
              ctx.send('stroke', { id: s + 1, c: s % 3, w: 1, p: pts }),
            )
          }
        }
        return
      }
      if (phase === 'draw' && guessed !== v.index) {
        guessed = v.index
        const words = (ctx.pack?.items ?? []).flatMap((i) => (i.type === 'term' ? [i.word] : []))
        if (words.length === 0) return
        const tries = ctx.rng.next() < ctx.accuracy ? ctx.rng.shuffle(words) : words.slice(0, 2)
        tries.forEach((w, i) => {
          ctx.later(botDelay(ctx.rng, 4000, 8000) + i * 1500, () => ctx.send('guess', { text: w }))
        })
      }
    },
  }
}

export default createBot
