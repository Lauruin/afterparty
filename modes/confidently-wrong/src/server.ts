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
  allVoted,
  allWritten,
  createState,
  hideEntry,
  MAX_ENTRY_LENGTH,
  privateView,
  publicView,
  scoreItem,
  startVote,
  startWrite,
  TRUTH_MS,
  VOTE_MS,
  vote,
  WRITE_MS,
  type WrongState,
  writeEntry,
} from './logic.ts'
import { meta } from './meta.ts'

const writeSchema = z.object({ text: z.string().max(MAX_ENTRY_LENGTH * 4) })
const voteSchema = z.object({ entry: z.string().regex(/^e\d{1,2}$/) })

/** playerId → team id for team rounds (T4.6); empty when nobody has a team. */
function teamsOf(ctx: RoundContext): Record<string, string> {
  return Object.fromEntries(
    ctx
      .players()
      .filter((p) => p.team)
      .map((p) => [p.id, p.team]),
  )
}

export const confidentlyWrong: ModeServer<WrongState> = {
  meta,
  createState: (ctx) => createState(ctx.items),
  phases(ctx, s) {
    // Read when the phase starts: the pace can change during the round (D92).
    const writeMs = () => scaled(WRITE_MS, ctx.settings)
    const voteMs = () => scaled(VOTE_MS, ctx.settings)
    const phases: ModePhaseDef<WrongState>[] = []
    s.tasks.forEach((_, i) => {
      phases.push(
        {
          id: 'write',
          durationMs: writeMs,
          canEndEarly: (c, st) => allWritten(st, connectedIds(c)),
          onEnter: (c, st) => startWrite(st, i, teamsOf(c)),
        },
        {
          id: 'vote',
          durationMs: voteMs,
          canEndEarly: (c, st) => allVoted(st, connectedIds(c)),
          onEnter: (c, st) => startVote(st, c.rng, c.now(), voteMs()),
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
        { id: 'truth', durationMs: () => TRUTH_MS },
      )
    })
    return phases
  },
  onMessage(ctx, s, playerId, type, data, phaseId) {
    if (type === 'write' && phaseId === 'write') {
      const p = writeSchema.safeParse(data)
      if (!p.success) return
      const r = writeEntry(s, playerId, p.data.text, ctx.now())
      if (r === 'isTruth') ctx.toast('mode.confidently-wrong.isTruth', {}, playerId)
      return
    }
    if (type === 'vote' && phaseId === 'vote') {
      const p = voteSchema.safeParse(data)
      if (p.success) vote(s, playerId, p.data.entry, ctx.now())
    }
  },
  // Moderation (T4.1): entries are listed during writing; hidden ones never reach the vote.
  moderationQueue: (_ctx, s, phaseId) =>
    phaseId === 'write'
      ? Object.entries(s.entries).map(([owner, e]) => ({
          id: owner,
          text: e.text,
          playerId: e.by,
          hidden: s.hidden.includes(owner),
        }))
      : [],
  onHostAction(_ctx, s, action, phaseId) {
    if (action.type === 'hide' && phaseId === 'write') hideEntry(s, action.entryId)
  },
  onTimerChange(_ctx, s, phaseId, change) {
    if (phaseId === 'vote') s.limitMs = shiftLimit(s.limitMs, change)
  },
  publicView: (_ctx, s, phaseId) => publicView(s, phaseId),
  privateView: (_ctx, s, phaseId, playerId) => privateView(s, phaseId, playerId),
}

export default confidentlyWrong
