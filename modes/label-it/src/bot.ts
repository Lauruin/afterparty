import { type BotFactory, botDelay } from '@afterparty/engine'
import type { LabelPrivate, LabelView } from './logic.ts'

/** Places each label correctly with probability `accuracy` (using the pack), then submits. */
export const createBot: BotFactory = (ctx) => {
  let done = -1
  return {
    update({ phase, view, priv }) {
      const v = view as LabelView | null
      const p = priv as LabelPrivate | null
      if (phase !== 'assign' || !v || done === v.index || p?.submitted) return
      done = v.index
      const page = ctx.pack?.ingest.pages.find((pg) => pg.index === v.slide)
      const used = new Set<number>()
      const picks = v.slots.map((slot) => {
        const block = page?.blocks.find((b) =>
          b.bbox.every((x, i) => Math.abs(x - (slot.bbox[i] ?? 0)) < 1e-6),
        )
        const correct = block ? v.chips.indexOf(block.text) : -1
        let chip =
          correct >= 0 && ctx.rng.next() < ctx.accuracy
            ? correct
            : ctx.rng.int(0, v.chips.length - 1)
        if (used.has(chip)) chip = v.chips.findIndex((_, i) => !used.has(i))
        used.add(chip)
        return chip
      })
      let t = botDelay(ctx.rng, 3000, 8000)
      picks.forEach((chip, slot) => {
        ctx.later(t, () => ctx.send('assign', { slot, chip }))
        t += botDelay(ctx.rng, 800, 3000)
      })
      ctx.later(t + 500, () => ctx.send('submit', {}))
    },
  }
}

export default createBot
