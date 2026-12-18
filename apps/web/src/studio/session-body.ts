import type { Pace } from '@afterparty/engine'

/** The starting pace (D92): one of the engine's PACE_STEPS, so Studio and host cannot drift. */
export type TimeScale = Pace

/**
 * Named time presets: label and a one-line difficulty hint each (D49), a subset of PACE_STEPS
 * (the host can also reach the steps in between live).
 */
export const TIME_PRESETS: { value: TimeScale; key: string }[] = [
  { value: 0.75, key: 'fast' },
  { value: 1, key: 'normal' },
  { value: 1.5, key: 'relaxed' },
  { value: 2, key: 'veryRelaxed' },
]

/** The on/off game options of the session (all on by default except phone answer texts). */
export interface SessionFlags {
  qte: boolean
  phoneText: boolean
  showMap: boolean
  powerUps: boolean
  allIn: boolean
  bets: boolean
  adapt: boolean
}

export const DEFAULT_FLAGS: SessionFlags = {
  qte: true,
  phoneText: false,
  showMap: true,
  powerUps: true,
  allIn: true,
  bets: true,
  adapt: true,
}

export interface SessionSetupInput {
  packSlug: string
  kind: 'auto' | 'manual'
  durationMin: number
  /** Mode ids in order (manual setup). */
  rounds: string[]
  /** Selected slide numbers; empty = the whole deck. */
  slides: number[]
  timeScale: TimeScale
  flags: SessionFlags
  /** Sprite pack id; empty = stick figures. */
  spritePack: string
  theme: string
}

/** The body of `POST /api/sessions`. */
export function buildSessionBody(i: SessionSetupInput) {
  const setup =
    i.kind === 'auto'
      ? { kind: 'auto', durationMin: i.durationMin }
      : { kind: 'manual', manualRounds: i.rounds.map((modeId) => ({ modeId })) }
  return {
    packSlug: i.packSlug,
    setup: {
      ...setup,
      ...(i.slides.length > 0 ? { slides: i.slides } : {}),
      settings: {
        timeScale: i.timeScale,
        qteEnabled: i.flags.qte,
        phoneAnswerText: i.flags.phoneText,
        showMap: i.flags.showMap,
        powerUps: i.flags.powerUps,
        allIn: i.flags.allIn,
        bets: i.flags.bets,
        adapt: i.flags.adapt,
        ...(i.spritePack ? { spritePack: i.spritePack } : {}),
        theme: i.theme,
      },
    },
  }
}
