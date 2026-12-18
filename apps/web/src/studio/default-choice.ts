import { type GenSettings, isHttpUrl, MODEL_NAME, type ProviderChoice } from './generation.ts'
import type { Readiness } from './local-ai.ts'

/** The four buttons of "Default for new packs", local first. */
export const DEFAULT_CHOICES = ['managed', 'ollama', 'anthropic', 'openai'] as const
export type DefaultChoice = (typeof DEFAULT_CHOICES)[number]

/** Why a choice cannot start yet; `ready` = nothing known to be missing. */
export type ChoiceHint =
  | 'ready'
  | 'keyMissing'
  | 'urlInvalid'
  | 'modelMissing'
  | 'engineMissing'
  | 'localChecking'
  | Exclude<Readiness, 'ready'>

/**
 * `localReadiness` = the built-in model manager's readiness; null while it is not known yet.
 * `engineIds` = the saved external engines, when they are loaded (a deleted engine is "missing").
 */
export function choiceHint(
  s: GenSettings,
  choice: ProviderChoice,
  localReadiness: Readiness | null,
  engineIds?: readonly string[],
): ChoiceHint {
  switch (choice) {
    case 'managed':
      return localReadiness === null ? 'localChecking' : localReadiness
    case 'engine':
      if (!s.engineId) return 'engineMissing'
      return !engineIds || engineIds.includes(s.engineId) ? 'ready' : 'engineMissing'
    case 'anthropic':
      return s.anthropicKey.trim().length >= 8 ? 'ready' : 'keyMissing'
    case 'ollama':
      if (!isHttpUrl(s.ollamaUrl)) return 'urlInvalid'
      return MODEL_NAME.test(s.ollamaModel.trim()) ? 'ready' : 'modelMissing'
    case 'openai':
      if (!isHttpUrl(s.customUrl)) return 'urlInvalid'
      return MODEL_NAME.test(s.customModel.trim()) ? 'ready' : 'modelMissing'
  }
}
