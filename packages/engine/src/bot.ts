import type { PackRuntime } from '@afterparty/pack-schema'
import type { Rng } from './rng.ts'

/** What a bot (T1.12, `modes/<id>/src/bot.ts`) can do. Bots are test tools: they may read the pack. */
export interface BotContext {
  playerId: string
  /** Probability of answering correctly. */
  accuracy: number
  rng: Rng
  /** The session's pack, if the bot runner could load it (used to know correct answers). */
  pack: PackRuntime | null
  send(type: string, data?: unknown): void
  /** Run `fn` after `ms` (cancelled when the bot leaves). */
  later(ms: number, fn: () => void): void
}

export interface BotInput {
  /** state.modePhase */
  phase: string
  /** Parsed state.modeView */
  view: unknown
  /** Latest private data for this mode (or null). */
  priv: unknown
}

export interface ModeBot {
  /** Called whenever the phase, view or private data changed. */
  update(input: BotInput): void
}

export type BotFactory = (ctx: BotContext) => ModeBot

/** Random delay in [minMs, maxMs]. */
export function botDelay(rng: Rng, minMs: number, maxMs: number): number {
  return rng.int(minMs, maxMs)
}

/** Choose the correct index with probability `accuracy`, else a random wrong one. */
export function botChoice(
  rng: Rng,
  accuracy: number,
  correct: number,
  optionCount: number,
): number {
  if (optionCount <= 1 || rng.next() < accuracy) return correct
  const wrong = Array.from({ length: optionCount }, (_, i) => i).filter((i) => i !== correct)
  return rng.pick(wrong)
}
