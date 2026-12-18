import type { Item, ItemType } from '@afterparty/pack-schema'

export type { Item, ItemType }

/** Static description of a game mode (architecture §6). */
export interface ModeMeta {
  /** kebab-case, equals the folder name. */
  id: string
  /** i18n key for the title. */
  titleKey: string
  /** i18n key: 1-line rules for the round intro. */
  rulesKey: string
  itemTypes: ItemType[]
  /** Hard minimum (the director never picks below). */
  minPlayers: number
  /** Hard maximum without teams. */
  maxPlayers: number
  /** Sweet spot [min, max]. */
  bestPlayers: [number, number]
  /** Switch to teams above this count (undefined = never). */
  teamsAbove?: number
  minItems: number
  maxItems: number
  /** Average, for time budgeting. */
  secondsPerItem: number
  /** Intro + final reveal. */
  overheadSeconds: number
  /**
   * Base answer-time multiplier on top of the session time scale (D49): slide modes need time
   * to read the slide. 1 = the mode's own constants.
   */
  timeFactor: number
  category: 'speed' | 'slide' | 'creative' | 'social' | 'coop' | 'breather'
  /** 1 calm, 3 hectic. */
  energy: 1 | 2 | 3
  hostRenderer: 'dom' | 'phaser'
  milestone: 'M1' | 'M2' | 'M3' | 'M4' | 'M5' | 'M6'
}

/** Points awarded to one player; the engine applies it, logs it and updates the player's score. */
export interface ScoreEvent {
  playerId: string
  /** Points to add (may be negative for penalties). */
  points: number
  /** Short machine-readable reason, e.g. 'correct', 'streak', 'partial', 'vote'. */
  reason: string
  /** Item the points relate to, if any. */
  itemId?: string
}

/** One answer, recorded for the end-of-session report. No personal data beyond the player id. */
export interface AnswerLogEntry {
  roundIndex: number
  modeId: string
  itemId: string
  playerId: string
  /** The player's answer in a JSON-serialisable form (choice index, text, order, ...). */
  answer: unknown
  /** true/false, or null when not binary (partial credit, votes). */
  correct: boolean | null
  /** 0..1 for partial-credit modes. */
  fraction?: number
  /** Server-measured answer time (see clock.answerElapsedMs); null if unanswered. */
  elapsedMs: number | null
  /** Points awarded for this answer. */
  points: number
  /** Server time (ms) the answer was received. */
  at: number
  /** All-in confidence 1..3 (T6.3), only in the all-in round. */
  confidence?: number
}

/** Per-session settings available to modes via the round context. */
export interface SessionSettings {
  /** Quick-time events on phones (boss-battle); off for accessibility. */
  qteEnabled: boolean
  /** Multiplier on all phase time limits (accessibility, 1 = normal). */
  timeScale: number
  /** pop-quiz: show the option texts on phones too (default off: the text is on the host screen). */
  phoneAnswerText: boolean
  /** Show the session map between rounds (T6.1, D68). */
  showMap: boolean
  /** Coins and the power-up shop between rounds (T6.2, D70). */
  powerUps: boolean
  /** All-in confidence wagers in a final pop-quiz round (T6.3, D70). */
  allIn: boolean
  /** High Stakes bets before player-vs-player rounds (T6.7, D69). */
  bets: boolean
  /** Quick recap and item swap after a weak round (T6.4, D71). */
  adapt: boolean
}

export const DEFAULT_SETTINGS: SessionSettings = {
  qteEnabled: true,
  timeScale: 1,
  phoneAnswerText: false,
  showMap: true,
  powerUps: true,
  allIn: true,
  bets: true,
  adapt: true,
}

/** One round of the session plan (architecture §8). */
export interface PlannedRound {
  modeId: string
  itemIds: string[]
  estimatedSeconds: number
  /** Human-readable explanation shown in the plan preview. */
  reason: string
  teams: boolean
}
