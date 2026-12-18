import {
  connectedIds,
  GUESS_MAX_LENGTH,
  type ModePhaseDef,
  type ModeServer,
  scaled,
  shiftLimit,
} from '@afterparty/engine'
import { isChunk } from '@afterparty/theme/strokes'
import { z } from 'zod'
import {
  createState,
  DRAW_MS,
  draw,
  drawDone,
  guess,
  PICK_MS,
  pickTerm,
  privateView,
  publicView,
  REVEAL_MS,
  type SketchState,
  scoreTurn,
  startDraw,
  startPick,
} from './logic.ts'
import { meta } from './meta.ts'

const pickSchema = z.object({ option: z.int().min(0).max(5) })
const guessSchema = z.object({ text: z.string().max(GUESS_MAX_LENGTH * 4) })

/**
 * Strokes go to the host screen only (`sketch:*` host messages), never into the synced state,
 * so phones do not download the drawing (game-modes.md "Bandwidth", D62).
 */
export const sketchIt: ModeServer<SketchState> = {
  meta,
  createState: (ctx) => createState(ctx.items, Math.max(1, connectedIds(ctx).length)),
  phases(ctx, s) {
    // Read when the phase starts: the pace can change during the round (D92).
    const drawMs = () => scaled(DRAW_MS, ctx.settings)
    const phases: ModePhaseDef<SketchState>[] = []
    s.turns.forEach((_, i) => {
      phases.push(
        {
          id: 'pick',
          durationMs: () => PICK_MS,
          canEndEarly: (_c, st) => st.chosen !== null,
          onEnter: (c, st) => {
            startPick(st, i, connectedIds(c), c.rng)
            c.sendHost('sketch:clear', { index: i })
          },
        },
        {
          id: 'draw',
          durationMs: drawMs,
          canEndEarly: (c, st) => drawDone(st, connectedIds(c)),
          onEnter: (c, st) => startDraw(st, c.now(), drawMs()),
          onExit: (c, st) => {
            const out = scoreTurn(
              st,
              c.players().map((p) => p.id),
              c.now(),
            )
            for (const e of out.events) c.award(e)
            for (const l of out.log) c.log(l)
          },
        },
        { id: 'reveal', durationMs: () => REVEAL_MS },
      )
    })
    return phases
  },
  onMessage(ctx, s, playerId, type, data, phaseId) {
    if (type === 'pick' && phaseId === 'pick') {
      const p = pickSchema.safeParse(data)
      if (p.success) pickTerm(s, playerId, p.data.option)
      return
    }
    if (phaseId !== 'draw') return
    if (type === 'stroke') {
      if (isChunk(data) && draw(s, playerId, { type: 'chunk', chunk: data }))
        ctx.sendHost('sketch:chunk', { index: s.index, chunk: data })
      return
    }
    if (type === 'undo' || type === 'clear') {
      if (draw(s, playerId, { type })) ctx.sendHost(`sketch:${type}`, { index: s.index })
      return
    }
    if (type === 'guess') {
      const p = guessSchema.safeParse(data)
      if (p.success) guess(s, playerId, p.data.text, ctx.now())
    }
  },
  hostSync(ctx, s) {
    ctx.sendHost('sketch:full', { index: s.index, drawing: s.drawing })
  },
  onTimerChange(_ctx, s, phaseId, change) {
    if (phaseId === 'draw' && s.guess) s.guess.limitMs = shiftLimit(s.guess.limitMs, change)
  },
  publicView: (ctx, s, phaseId) => publicView(s, phaseId, ctx.now()),
  privateView: (_ctx, s, phaseId, playerId) => privateView(s, phaseId, playerId),
}

export default sketchIt
