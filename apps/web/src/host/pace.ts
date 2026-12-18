import { MAX_PACE, MIN_PACE, type Pace, stepPace } from '@afterparty/engine'

/** "×1.25" in the UI language's number format ("×1,25" in German). */
export function formatPace(pace: number, lang: string): string {
  return `×${new Intl.NumberFormat(lang, { maximumFractionDigits: 2 }).format(pace)}`
}

/** Host keyboard (T7.16): + (or =) for more time, - for less; null for other keys. */
export function paceKeyDirection(key: string): 1 | -1 | null {
  if (key === '+' || key === '=') return 1
  if (key === '-' || key === '_') return -1
  return null
}

/** The pace one step further, or null when already at that end (nothing to send). */
export function nextPace(current: number, dir: 1 | -1): Pace | null {
  if ((dir > 0 && current >= MAX_PACE) || (dir < 0 && current <= MIN_PACE)) return null
  return stepPace(current, dir)
}
