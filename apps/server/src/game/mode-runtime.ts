import type { OpenChoice, Pace, PowerUpId } from '@afterparty/engine'
import type { PackRuntime } from '@afterparty/pack-schema'
import type { SessionSetup } from './messages.ts'
import type { GameState, Phase } from './state.ts'

/**
 * What GameRoom offers the round runner (T1.8/T1.9). GameRoom owns the room lifecycle
 * (joins, identity, kick, lock, pause, rate limits, disposal); the runtime owns everything
 * after `host:begin` (planning, round flow, modes, scoring).
 */
export interface RoomHandle {
  /** Synced state. The runtime may write phase/round/mode fields and player scores. */
  readonly state: GameState
  readonly code: string
  readonly pack: PackRuntime
  readonly setup: SessionSetup
  /** Random session seed (architecture §7.5), stored in the session result. */
  readonly seed: number
  /** Server epoch ms. */
  now(): number
  /** Sets `state.phase`; GameRoom schedules disposal 10 min after 'ended'. */
  setPhase(phase: Phase): void
  /** Room-clock timer (paused/cleared with the room). Returns a cancel function. */
  setTimeout(fn: () => void, ms: number): () => void
  /** `private` message to one player (all of their connected clients). */
  sendPrivate(playerId: string, data: unknown): void
  /** `host` message to the host and remote clients. */
  sendHost(type: string, data: unknown): void
  /** `toast` to one player, or to everyone when `playerId` is omitted. */
  toast(key: string, params?: Record<string, string | number>, playerId?: string): void
}

/**
 * Plug-in point for the round runner. All hooks are called after GameRoom has validated the
 * message (Zod), the sender's role and the rate limit.
 */
export interface ModeRuntime {
  /** Called right after `host:begin` moved the room from 'lobby' to 'planning'. */
  onBegin(): void
  /** `host:next`: end the current phase now. */
  onNext(): void
  /** `host:skipRound`: jump to round-results. */
  onSkipRound(): void
  /** `host:pause`. GameRoom already set `state.paused` and froze `phaseEndsAt` (0 while paused). */
  onPause(remainingMs: number): void
  /** `host:resume`. GameRoom already restored `phaseEndsAt = now + remainingMs`. */
  onResume(remainingMs: number): void
  /**
   * `host:pace` (T7.16, D92): the new pace. The runtime owns it (`state.pace`), rescales the
   * running timer and uses it for every later phase. GameRoom already rate limited it.
   */
  onPace(pace: Pace): void
  /** `mode` message from a player. */
  onModeMessage(playerId: string, type: string, data: unknown): void
  /** `shop:buy` from a player (T6.2): a power-up for the next round, or null = skip. */
  onShop(playerId: string, powerUp: PowerUpId | null): void
  /** `bets:act` from a player (T6.7): an open bet (tier or fold) or a call-step answer. */
  onBet(playerId: string, choice: OpenChoice | 'call'): void
  /** Moderation and Studio preview messages. */
  onHostMessage(
    msg:
      | { type: 'hide'; entryId: string }
      | { type: 'voidItem'; itemId: string }
      | { type: 'rerollRound'; roundIndex: number }
      | { type: 'playAgain' }
      | { type: 'report' }
      | { type: 'buzz' }
      /** The remote asks for the current moderation queue (after joining). */
      | { type: 'moderation' },
  ): void
  /** End-of-session feedback from a player (final screen, D51). Text is already filtered. */
  onFeedback(playerId: string, text: string, rating: number | null): void
  /** A new player joined (late joiners) or a known player came back. */
  onPlayerJoin(playerId: string, rejoin: boolean): void
  /** The player lost connection (they may come back) or was kicked (`kicked: true`). */
  onPlayerLeave(playerId: string, kicked: boolean): void
  /** The room is disposing. */
  dispose(): void
}

export type ModeRuntimeFactory = (room: RoomHandle) => ModeRuntime

/** Placeholder until T1.8/T1.9: lobby → planning works, nothing runs after that. */
export const createStubRuntime: ModeRuntimeFactory = () => ({
  onBegin() {
    // TODO(T1.9/T1.10): plan the session with the director and start the first round-intro.
  },
  onNext() {},
  onSkipRound() {},
  onPause() {},
  onResume() {},
  onPace() {},
  onModeMessage() {},
  onShop() {},
  onBet() {},
  onHostMessage() {},
  onFeedback() {},
  onPlayerJoin() {},
  onPlayerLeave() {},
  dispose() {},
})
