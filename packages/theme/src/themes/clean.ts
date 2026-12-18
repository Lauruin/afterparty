import type { Theme } from './types.ts'

/**
 * "Clean" (D89, D94): light and flat. Cool neutral greys with one blue for actions, the
 * Okabe–Ito answer and category colours unchanged (players learn them), Atkinson Hyperlegible
 * Next for projector legibility, one 12 px radius, one 2 px stroke, exact geometry, no boil.
 */
export const clean: Theme = {
  id: 'clean',
  render: 'crisp',
  colorScheme: 'light',
  colors: {
    paper: '#F3F4F6',
    card: '#FFFFFF',
    paperDeep: '#E6E9EE',
    ink: '#111827',
    muted: '#4B5563',
    line: '#828A96',
    shadow: '#E1E4E9',
    ghost: '#9AA1AD',
    note: '#FDF2C8',
    defaultAccent: '#2952CC',
    correct: '#08775A',
    wrong: '#C24A0E',
    highlight: '#E69F00',
    selected: '#56B4E9',
    yellow: '#E8C21C',
    blue: '#2952CC',
  },
  answers: { circle: '#E69F00', triangle: '#56B4E9', square: '#009E73', star: '#CC79A7' },
  categories: {
    speed: '#E69F00',
    slide: '#56B4E9',
    social: '#CC79A7',
    creative: '#E8C21C',
    coop: '#009E73',
    breather: '#2952CC',
  },
  font: {
    body: "'Atkinson Hyperlegible Next', system-ui, sans-serif",
    heading: "'Atkinson Hyperlegible Next', system-ui, sans-serif",
    bodyWeight: 400,
    headingWeight: 700,
    buttonWeight: 600,
    // Atkinson's zero is slashed (no feature turns it off) and reads like "Ø" on a projector;
    // Space Grotesk (already bundled for Neon) has a plain zero and tabular figures.
    numeric: "'Space Grotesk', 'Atkinson Hyperlegible Next', system-ui, sans-serif",
    headingTracking: '-0.01em',
  },
  stroke: { ui: 2, figure: 3.5 },
  radius: { card: 12, input: '10px' },
  elevation: '0 1px 2px rgb(17 24 39 / 0.06), 0 4px 12px rgb(17 24 39 / 0.06)',
  glow: 0,
  tint: 0.16,
  motion: { boil: false, fast: '160ms', easing: 'cubic-bezier(0.2, 0, 0, 1)' },
}
