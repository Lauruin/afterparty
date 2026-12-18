import { colors } from '../tokens.ts'

/**
 * Stroke and fill of a hand-drawn (rough) `SketchButton`. Disabled buttons turn grey, except a
 * `marked` one (the player's locked pick on the phone), which keeps its colour so the player
 * still sees what they chose.
 */
export function roughButtonColours(
  fill: string | undefined,
  disabled: boolean,
  marked: boolean,
): { stroke: string; fill: string | undefined } {
  const grey = disabled && !marked
  return {
    stroke: grey ? colors.ghost : colors.ink,
    fill: fill === undefined ? undefined : grey ? colors.shadow : fill,
  }
}
