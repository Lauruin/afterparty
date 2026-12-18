import type { Usage } from './provider/types.ts'

export const GENERATE_STEPS = ['plan', 'draft', 'repair', 'review', 'fix', 'write'] as const
export type GenerateStep = (typeof GENERATE_STEPS)[number]

type Common = {
  /** Running token total of this run (cached steps cost nothing). */
  usage: Usage
}

/** Progress of a run, for the CLI and the Studio progress UI. `batch` is 1-based, 0 = whole deck. */
export type ProgressEvent = Common &
  (
    | { type: 'step'; step: GenerateStep; batch: number; batches: number; slides: number[] }
    | {
        type: 'batch'
        batch: number
        batches: number
        slides: number[]
        kept: number
        dropped: number
        cached: boolean
      }
    | { type: 'done'; items: number; dropped: number }
  )

/** Thrown when the caller's AbortSignal fires; finished steps stay cached for a resume. */
export class GenerationCancelled extends Error {
  constructor() {
    super('Generation was cancelled')
    this.name = 'GenerationCancelled'
  }
}

/** A step failed even after its retries (e.g. the plan never matched the schema). */
export class GenerationFailed extends Error {
  readonly step: GenerateStep
  constructor(step: GenerateStep, message: string) {
    super(message)
    this.name = 'GenerationFailed'
    this.step = step
  }
}
