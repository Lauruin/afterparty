/**
 * Room phases the host can move on from (D78): `host:next` ends the current step and
 * `host:skipRound` skips or ends it. One list for the server runner and the presenter remote.
 */
export const STEP_PHASES = ['round-intro', 'bets', 'round', 'round-results', 'map', 'shop'] as const
export type StepPhase = (typeof STEP_PHASES)[number]

export function isStepPhase(phase: string): phase is StepPhase {
  return (STEP_PHASES as readonly string[]).includes(phase)
}
