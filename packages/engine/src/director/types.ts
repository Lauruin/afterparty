import type { PackRuntime } from '@afterparty/pack-schema'
import type { ModeMeta, PlannedRound } from '../types.ts'

export type Vibe = 'chill' | 'competitive' | 'creative'

export type DirectorSetup = {
  kind: 'auto' | 'guided' | 'manual'
  /** Default 12. */
  durationMin?: number
  vibe?: Vibe
  focusConceptIds?: string[]
  disabledModes?: string[]
  teams?: 'auto' | 'on' | 'off'
  manualRounds?: { modeId: string; itemIds?: string[] }[]
  /** Only use items that refer to at least one of these slides (1-based). Empty/absent = all. */
  slides?: number[]
}

export type ArcSlot =
  'opener' | 'main' | 'slide' | 'social' | 'creative' | 'speed' | 'breather' | 'finale' | 'manual'

/** i18n key plus interpolation parameters. */
export type PlanReason = { key: string; params: Record<string, string | number> }

/**
 * PlannedRound with a structured reason. docs/architecture.md §8 types `reason` as a plain string;
 * the director returns an i18n key with params instead so the UI can translate it.
 */
export type DirectedRound = Omit<PlannedRound, 'reason'> & {
  reason: PlanReason
  slot: ArcSlot
}

/** ModeMeta, optionally carrying the registry's `implemented` flag. */
export type DirectorMode = ModeMeta & { implemented?: boolean }

export type PlanInput = {
  pack: PackRuntime
  modes: readonly DirectorMode[]
  playerCount: number
  setup: DirectorSetup
  seed: number
  /** Modes the registry can run. Defaults to the modes with `implemented: true`. */
  implementedModes?: ReadonlySet<string>
}

/** Warnings are `key` or `key:arg` strings (i18n keys under `director.warning.*`). */
export type PlanResult = { rounds: DirectedRound[]; warnings: string[] }
