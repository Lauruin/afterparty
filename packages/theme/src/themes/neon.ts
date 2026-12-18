import type { Theme } from './types.ts'

/**
 * "Neon" (D95): a restrained dark look for dimmed rooms. Near-black navy surfaces, thin
 * precise lines, cyan as the one action colour and magenta for winners and highlights; a soft
 * glow only on focus, the active pick and correct answers. Answer colours are brightened
 * Okabe–Ito hues re-tuned on dark so they stay apart for colour-blind players (checked by
 * `themes.test.ts` with simulated protan-, deutan- and tritanopia). Space Grotesk for text,
 * JetBrains Mono only for numbers that tick.
 */
export const neon: Theme = {
  id: 'neon',
  render: 'crisp',
  colorScheme: 'dark',
  colors: {
    paper: '#070B14',
    card: '#0C1322',
    paperDeep: '#121B2D',
    ink: '#E6EDF7',
    muted: '#97A6BC',
    line: '#5A6D8E',
    shadow: '#1A2538',
    ghost: '#53627B',
    note: '#0F2A3A',
    defaultAccent: '#22D3EE',
    correct: '#3DDC97',
    wrong: '#FF7A59',
    highlight: '#F472D0',
    selected: '#22D3EE',
    yellow: '#FACC15',
    blue: '#60A5FA',
  },
  answers: { circle: '#FFC23D', triangle: '#2E9BFF', square: '#34E89A', star: '#FF85CB' },
  categories: {
    speed: '#FFC23D',
    slide: '#22D3EE',
    social: '#F472D0',
    creative: '#C4B5FD',
    coop: '#34E89A',
    breather: '#60A5FA',
  },
  font: {
    body: "'Space Grotesk', system-ui, sans-serif",
    heading: "'Space Grotesk', system-ui, sans-serif",
    numeric: "'JetBrains Mono', ui-monospace, monospace",
    bodyWeight: 400,
    headingWeight: 600,
    buttonWeight: 500,
    headingTracking: '0',
  },
  stroke: { ui: 1.5, figure: 3 },
  radius: { card: 6, input: '4px' },
  elevation: '0 6px 20px rgb(0 0 0 / 0.45)',
  glow: 10,
  tint: 0.14,
  motion: { boil: false, fast: '140ms', easing: 'cubic-bezier(0.2, 0, 0, 1)' },
}
