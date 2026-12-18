import type { Item, PackRuntime } from '@afterparty/pack-schema'
import type { TimerChange } from './pace.ts'
import type { PhaseDef } from './phase-machine.ts'
import type { PowerUpId } from './power-ups.ts'
import type { Rng } from './rng.ts'
import type { AnswerLogEntry, ModeMeta, ScoreEvent, SessionSettings } from './types.ts'

/** A player as a mode sees it (architecture §6). */
export interface RoundPlayer {
  id: string
  name: string
  team: string
  connected: boolean
}

/** What the runtime offers a mode during one round (architecture §6 `RoundContext`). */
export interface RoundContext {
  roundIndex: number
  /** Items chosen by the director, in play order. */
  items: Item[]
  /** Live player list (late joiners appear here). */
  players(): readonly RoundPlayer[]
  pack: PackRuntime
  /** Seeded and deterministic for the session seed + round index. */
  rng: Rng
  /**
   * `timeScale` is live (T7.16, D92): the presenter can change the pace during the game. Read it
   * when a phase starts (inside `durationMs`/`onEnter`), never once in `phases()`.
   */
  settings: SessionSettings
  /** The session's final round (all-in applies here to pop-quiz, T6.3). */
  finalRound: boolean
  /**
   * Power-ups bought for this round, by player id (T6.2). PRIVATE: never put them (or what they
   * reveal, like fifty-fifty's removed options) into `publicView`.
   */
  powerUps: Readonly<Record<string, PowerUpId>>
  /** Server epoch ms. */
  now(): number
  /** Extra `private` message to one player (the runtime also syncs `privateView` itself). */
  sendPrivate(playerId: string, data: unknown): void
  /** `host` message to the host and remote screens. */
  sendHost(type: string, data: unknown): void
  /** i18n toast to one player (or everyone). */
  toast(key: string, params?: Record<string, string | number>, playerId?: string): void
  /** The runtime applies the points, updates the score and remembers them for round results. */
  award(e: ScoreEvent): void
  /** Answer log for the report; roundIndex and modeId are filled in by the runtime. */
  log(e: Omit<AnswerLogEntry, 'roundIndex' | 'modeId'>): void
}

export type HostAction = { type: 'hide'; entryId: string } | { type: 'buzz' }

export interface ModerationEntry {
  id: string
  text: string
  /** Player id of the author. */
  playerId: string
  hidden: boolean
}

export type ModePhaseDef<S> = PhaseDef<S, RoundContext>

/**
 * Server half of a game mode (architecture §6). All functions are called by the runtime in
 * `apps/server`; they must not use timers or I/O. Scaled durations are computed when the phase
 * starts from the live `ctx.settings.timeScale` (pace, D92), e.g. `durationMs: (c) => scaled(MS, c.settings)`.
 */
export interface ModeServer<S = unknown> {
  meta: ModeMeta
  createState(ctx: RoundContext): S
  /** The phase list for the round (may repeat per item). A phase with duration 0 is skipped. */
  phases(ctx: RoundContext, s: S): ModePhaseDef<S>[]
  /** A `mode` message from a player; `phaseId` is the current phase. Validate `data` with Zod. */
  onMessage(
    ctx: RoundContext,
    s: S,
    playerId: string,
    type: string,
    data: unknown,
    phaseId: string,
  ): void
  /** → `state.modeView`. NO secrets before the reveal phase. */
  publicView(ctx: RoundContext, s: S, phaseId: string): unknown
  /** → `private` message to one player (sent when it changes). */
  privateView?(ctx: RoundContext, s: S, phaseId: string, playerId: string): unknown
  /**
   * Presenter action from the remote (T4.1): hide a player-written entry (`entryId` = the
   * entry's id as listed in the moderation queue) or a taboo buzz. Optional.
   */
  onHostAction?(ctx: RoundContext, s: S, action: HostAction, phaseId: string): void
  /**
   * The host (re)connected and asks for host-only data it may have missed (e.g. the strokes of
   * the current drawing); send it with `ctx.sendHost`. Optional.
   */
  hostSync?(ctx: RoundContext, s: S, phaseId: string): void
  /** Moderation queue for the presenter remote (player-written entries of the current phase). */
  moderationQueue?(ctx: RoundContext, s: S, phaseId: string): ModerationEntry[]
  /**
   * Power-ups that work in a round of this mode with these items (T6.2); omitted = none, and the
   * shop shows them disabled. The mode applies them itself (engine `power-ups.ts`).
   */
  powerUps?(items: readonly Item[]): PowerUpId[]
  /**
   * The pace changed while this phase's timer ran (T7.16): the remaining time moved from
   * `change.fromMs` to `change.toMs`. Modes with their own per-item limit (speed points, hints)
   * move it too (`shiftLimit`). Optional.
   */
  onTimerChange?(ctx: RoundContext, s: S, phaseId: string, change: TimerChange): void
  /** A player joined during the round or came back. */
  onPlayerJoin?(ctx: RoundContext, s: S, playerId: string): void
}

/** Answer phase duration scaled by the live session pace (game-modes.md "Time scale", D92). */
export function scaled(ms: number, settings: SessionSettings): number {
  return Math.round(ms * (settings.timeScale > 0 ? settings.timeScale : 1))
}

/** Connected player ids. */
export function connectedIds(ctx: RoundContext): string[] {
  return ctx
    .players()
    .filter((p) => p.connected)
    .map((p) => p.id)
}
