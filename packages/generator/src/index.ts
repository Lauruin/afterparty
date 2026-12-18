export const PACKAGE_NAME = '@afterparty/generator'

export { type BatchJob, runBatch } from './batch.ts'
export { CACHE_VERSION, cacheDir, clearCache } from './cache.ts'
export { GeneratorInputError, readIngest } from './deck.ts'
export {
  GENERATE_STEPS,
  type GenerateStep,
  GenerationCancelled,
  GenerationFailed,
  type ProgressEvent,
} from './events.ts'
export type { ItemProblem } from './items.ts'
export {
  type GenerateOptions,
  type GenerateResult,
  generatePack,
  normalizeSelection,
} from './pipeline.ts'
export {
  buildExternalAgentPrompt,
  type ExternalDeck,
  type ExternalPrompt,
} from './prompts/external.ts'
export { guideVersion, readPromptSources } from './prompts/sources.ts'
export {
  ANTHROPIC_BASE_URL,
  type AnthropicConfig,
  createAnthropicProvider,
  DEFAULT_ANTHROPIC_MODEL,
  type Effort,
} from './provider/anthropic.ts'
export { ProviderError, type ProviderErrorCode } from './provider/http.ts'
export {
  createOpenAiProvider,
  DEFAULT_OPENAI_BASE_URL,
  type OpenAiConfig,
} from './provider/openai.ts'
export { scrubSecrets } from './provider/scrub.ts'
export {
  type CompletionRequest,
  type CompletionResult,
  type ContentPart,
  PROVIDER_IDS,
  type Provider,
  type ProviderId,
  type Usage,
} from './provider/types.ts'
export {
  pickSampleSlides,
  planFromPack,
  type SampleOptions,
  type SampleResult,
  sampleItems,
  sampleTargets,
} from './sample.ts'
export type { Finding } from './schemas.ts'
