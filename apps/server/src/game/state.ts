import { type SchemaType, schema, t } from '@colyseus/schema'

/**
 * Synced room state (docs/architecture.md §4). Built with the @colyseus/schema 5 `schema()`
 * builder instead of `@type()` decorators: decorators need legacy `experimentalDecorators`
 * and `useDefineForClassFields: false`, which our toolchain (tsx, Vitest, TS 7) does not use.
 *
 * Everything in here is visible to every client. Never add secrets (host secret, player
 * tokens, correct answers before reveal).
 */
export const PlayerState = schema(
  {
    /** Stable player id (not the token!). */
    id: t.string().default(''),
    name: t.string().default(''),
    /** JSON: {color, accessory}. */
    avatar: t.string().default(''),
    score: t.number().default(0),
    connected: t.boolean().default(false),
    /** Version of the drawn avatar face (T5.5); 0 = none. Faces load via HTTP, not state. */
    drawn: t.number().default(0),
    /** What was drawn (T5.6): 'face' | 'body'; '' = none. */
    drawnKind: t.string().default(''),
    /** '' when no teams. */
    team: t.string().default(''),
    /** Coin balance (T6.2): earned per round (points / 100), minus what the shop took. */
    coins: t.number().default(0),
    /** Account level for a badge (T7.15, D91); 0 = guest. The account itself is never synced. */
    level: t.number().default(0),
  },
  'PlayerState',
)
export type PlayerState = SchemaType<typeof PlayerState>

export const PHASES = [
  'lobby',
  'planning',
  'round-intro',
  'round',
  'round-results',
  'map',
  'shop',
  'bets',
  'final',
  'ended',
] as const
export type Phase = (typeof PHASES)[number]

export const GameState = schema(
  {
    code: t.string().default(''),
    /** Pack slug, for slide image URLs (`/packs/<slug>/slides/…`, public anyway). */
    packSlug: t.string().default(''),
    /** Sprite pack id (`/api/sprites/<id>`, public) every character is drawn with; '' = none. */
    spritePack: t.string().default(''),
    /** Theme id for every screen of the session (T7.17); '' = default. Public. */
    theme: t.string().default(''),
    phase: t.string<Phase>().default('lobby'),
    locked: t.boolean().default(false),
    paused: t.boolean().default(false),
    /** Live pace (T7.16, D92): multiplier on the scaled time limits, one of engine PACE_STEPS. */
    pace: t.number().default(1),
    roundIndex: t.number().default(0),
    roundCount: t.number().default(0),
    modeId: t.string().default(''),
    /** Phase id inside the mode, e.g. 'question'. */
    modePhase: t.string().default(''),
    /** Server epoch ms; 0 = no timer. */
    phaseEndsAt: t.number().default(0),
    /** JSON from mode.publicView(); NO secrets before reveal. */
    modeView: t.string().default(''),
    /** JSON: [{modeId, title}] for the map. */
    planView: t.string().default(''),
    players: t.map(PlayerState),
  },
  'GameState',
)
export type GameState = SchemaType<typeof GameState>
