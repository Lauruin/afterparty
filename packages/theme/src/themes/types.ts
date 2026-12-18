import type { AnswerShapeName, ModeCategory } from '../vocab.ts'
import type { ThemeId } from './ids.ts'

/**
 * Colour roles every theme defines (T7.17, D94). Components use the role, never a hue:
 * `colors.<role>` in tokens.ts is the live CSS variable for it.
 */
export const COLOR_TOKENS = [
  /** Page background. */
  'paper',
  /** Raised surface: cards, inputs, QR code, panels. */
  'card',
  /** Quiet panel, bars, progress tracks. */
  'paperDeep',
  /** Text and primary strokes. */
  'ink',
  /** Secondary text. */
  'muted',
  /** Borders of surfaces and controls (scribble: ink). */
  'line',
  /** Offset shadow outline, dashed separators, disabled fills. */
  'shadow',
  /** Disconnected players, disabled strokes. */
  'ghost',
  /** Pale highlight behind text: explanations, "you" rows, featured cards. */
  'note',
  /** Brand colour: primary actions, focus ring, wordmark (deck colours may replace it). */
  'defaultAccent',
  /** Right answer (always with a tick). */
  'correct',
  /** Wrong answer, errors, damage (always with a cross or text). */
  'wrong',
  /** Warm emphasis fill: winners, the secret word, featured entries. */
  'highlight',
  /** The player's current pick on the phone. */
  'selected',
  /** Okabe–Ito yellow (status "starting", stars). */
  'yellow',
  /** Okabe–Ito blue (info accents). */
  'blue',
] as const
export type ColorToken = (typeof COLOR_TOKENS)[number]

/** 'rough' = rough.js hand-drawn shapes with line boil; 'crisp' = exact geometry. */
export type RenderStyle = 'rough' | 'crisp'

export interface Theme {
  id: ThemeId
  render: RenderStyle
  colorScheme: 'light' | 'dark'
  /** Hex (#RRGGBB) per role. */
  colors: Record<ColorToken, string>
  /** Answer slot colours; colour-blind safe and always shown with the shape. */
  answers: Record<AnswerShapeName, string>
  /** Category accents; always shown with the category symbol and name. */
  categories: Record<ModeCategory, string>
  font: {
    /** CSS font-family lists. */
    body: string
    heading: string
    bodyWeight: number
    headingWeight: number
    /** Labels on buttons and chips. */
    buttonWeight: number
    /** Heading letter-spacing (CSS length). */
    headingTracking: string
    /** Numbers that tick (timers, scores, room code): tabular figures; may equal `body`. */
    numeric: string
  }
  /** Stroke weights in px: one for UI shapes, one for figures. */
  stroke: { ui: number; figure: number }
  radius: {
    /** Cards and buttons drawn crisp. */
    card: number
    /** Inputs and selects (CSS border-radius value). */
    input: string
  }
  /** CSS box-shadow of raised crisp surfaces; never 'none' (flat: '0 0 #0000'), it is combined with borders. */
  elevation: string
  /**
   * Blur radius in px of the soft light around focus, the active control and correct answers;
   * 0 = no glow. Used sparingly (D95): never on body text or plain cards.
   */
  glow: number
  /** Fill opacity of a "hachure" fill drawn crisp (a light tint of the colour). */
  tint: number
  motion: {
    /** Redraw hand-drawn lines a few times a second (stick figures, rough only). */
    boil: boolean
    /** Short UI transitions (CSS time). */
    fast: string
    easing: string
  }
}

/** Text on background pairs that must reach 4.5:1 (WCAG AA body text, projectors wash out). */
export const TEXT_PAIRS: readonly (readonly [ColorToken, ColorToken])[] = [
  ['ink', 'paper'],
  ['ink', 'card'],
  ['ink', 'paperDeep'],
  ['ink', 'note'],
  ['muted', 'paper'],
  ['muted', 'card'],
  ['paper', 'ink'],
]

/** Large text and status marks (ticks, crosses, "+120", the accent rule): at least 3:1. */
export const LARGE_PAIRS: readonly (readonly [ColorToken, ColorToken])[] = [
  ['correct', 'card'],
  ['wrong', 'card'],
  ['correct', 'paper'],
  ['wrong', 'paper'],
  ['defaultAccent', 'paper'],
]
