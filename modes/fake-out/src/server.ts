import {
  connectedIds,
  type ModePhaseDef,
  type ModeServer,
  type RoundContext,
  scaled,
  shiftLimit,
} from '@afterparty/engine'
import { z } from 'zod'
import {
  allChosen,
  allWritten,
  CHOOSE_MS,
  choose,
  createState,
  type FakeState,
  hideLie,
  MAX_LIE_LENGTH,
  privateView,
  publicView,
  revealMs,
  scoreItem,
  startChoose,
  startWrite,
  WRITE_MS,
  writeLie,
} from './logic.ts'
import { meta } from './meta.ts'

// Raw length is checked loosely; cleanEntry cuts to MAX_LIE_LENGTH.
const writeSchema = z.object({ text: z.string().max(MAX_LIE_LENGTH * 4) })
const chooseSchema = z.object({ option: z.string().regex(/^o\d{1,2}$/) })

/** playerId → team id for team rounds (T4.6); empty when nobody has a team. */
function teamsOf(ctx: RoundContext): Record<string, string> {
  return Object.fromEntries(
    ctx
      .players()
      .filter((p) => p.team)
      .map((p) => [p.id, p.team]),
  )
}

export const fakeOut: ModeServer<FakeState> = {
  meta,
  createState: (ctx) => createState(ctx.items),
  phases(ctx, s) {
    // Read when the phase starts: the pace can change during the round (D92).
    const writeMs = () => scaled(WRITE_MS, ctx.settings)
    const chooseMs = () => scaled(CHOOSE_MS, ctx.settings)
    const phases: ModePhaseDef<FakeState>[] = []
    s.tasks.forEach((_, i) => {
      phases.push(
        {
          id: 'write',
          durationMs: writeMs,
          canEndEarly: (c, st) => allWritten(st, connectedIds(c)),
          onEnter: (c, st) => startWrite(st, i, teamsOf(c)),
        },
        {
          id: 'choose',
          durationMs: chooseMs,
          canEndEarly: (c, st) => allChosen(st, connectedIds(c)),
          onEnter: (c, st) =>
            startChoose(
              st,
              c.players().map((p) => p.id),
              c.rng,
              c.now(),
              chooseMs(),
            ),
          onExit: (c, st) => {
            const out = scoreItem(
              st,
              c.players().map((p) => p.id),
              c.now(),
            )
            for (const e of out.events) c.award(e)
            for (const l of out.log) c.log(l)
          },
        },
        { id: 'reveal', durationMs: (_c, st) => revealMs(st) },
      )
    })
    return phases
  },
  onMessage(ctx, s, playerId, type, data, phaseId) {
    if (type === 'write' && phaseId === 'write') {
      const p = writeSchema.safeParse(data)
      if (!p.success) return
      const r = writeLie(s, playerId, p.data.text, ctx.now())
      if (r === 'tooClose') ctx.toast('mode.fake-out.tooClose', {}, playerId)
      return
    }
    if (type === 'choose' && phaseId === 'choose') {
      const p = chooseSchema.safeParse(data)
      if (p.success) choose(s, playerId, p.data.option, ctx.now())
    }
  },
  // Moderation (T4.1): entries are listed during writing; hidden ones never reach the vote.
  moderationQueue: (_ctx, s, phaseId) =>
    phaseId === 'write'
      ? Object.entries(s.lies).map(([owner, e]) => ({
          id: owner,
          text: e.text,
          playerId: e.by,
          hidden: s.hidden.includes(owner),
        }))
      : [],
  onHostAction(_ctx, s, action, phaseId) {
    if (action.type === 'hide' && phaseId === 'write') hideLie(s, action.entryId)
  },
  onTimerChange(_ctx, s, phaseId, change) {
    if (phaseId === 'choose') s.limitMs = shiftLimit(s.limitMs, change)
  },
  publicView: (_ctx, s, phaseId) => publicView(s, phaseId),
  privateView: (_ctx, s, phaseId, playerId) => privateView(s, phaseId, playerId),
}

export default fakeOut
