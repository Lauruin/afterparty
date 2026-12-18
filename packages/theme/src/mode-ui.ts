/** Props contract between the web app and the web halves of a mode (host.tsx, controller.tsx). */
import type { DrawnAvatar } from './stickman/StickFigure.tsx'

export interface PlayerSnap {
  id: string
  name: string
  /** JSON {color, accessory}; parse with `parseAvatar`. */
  avatar: string
  score: number
  connected: boolean
  team: string
  /** Version of the player's drawn avatar face (T5.5); 0 or missing = none. */
  drawn?: number
  /** What was drawn: 'face' or 'body' (T5.6); '' = none. */
  drawnKind?: string
  /** Coin balance for power-ups (T6.2). */
  coins?: number
  /** Account level for a badge (T7.15); 0 or missing = guest. */
  level?: number
}

export type SoundName =
  'tick' | 'correct' | 'wrong' | 'reveal' | 'whoosh' | 'fall' | 'hit' | 'victory' | 'join'

interface CommonProps<V> {
  modeId: string
  /** Phase id inside the mode, e.g. 'answer'. */
  phase: string
  /** Server epoch ms; 0 = no timer. */
  phaseEndsAt: number
  /** Current server time (client clock + offset). */
  serverNow: () => number
  /** Parsed `state.modeView` (null before the first view arrives). */
  view: V | null
  players: PlayerSnap[]
  /** URL of a slide image: 'large' = 1600 px PNG for the host, 'small' = 800 px WebP for phones. */
  slideUrl: (slide: number, size?: 'large' | 'small') => string
  /** Adaptive accent colour from the deck palette. */
  accent: string
  paused: boolean
  /** A player's drawn avatar (face or whole body, T5.5/T5.6), or null; pass it to `StickFigure`'s `face`. */
  faceUrl?: (player: PlayerSnap) => DrawnAvatar | null
}

export interface HostProps<V = unknown> extends CommonProps<V> {
  /** Subscribe to `host` messages of the mode. Returns an unsubscribe function. */
  onHostMessage: (fn: (type: string, data: unknown) => void) => () => void
  /** Plays a sound effect (respects the global mute). */
  sound: (name: SoundName) => void
  /**
   * Read text aloud in the host language (T7.11): no-op unless the host switched TTS on, queued
   * so utterances never overlap. Prefer `useReadAloud(speak, text)` over calling it directly.
   */
  speak: (text: string) => void
}

export interface ControllerProps<V = unknown, P = unknown> extends CommonProps<V> {
  me: PlayerSnap
  /** Latest `private` data for this mode (null until the first one arrives). */
  priv: P | null
  send: (type: string, data?: unknown) => void
  /** Vibrate briefly if supported (feedback on phones). */
  buzz: (ms?: number) => void
}
