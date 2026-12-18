export const PACKAGE_NAME = '@afterparty/pack-schema'

export * from './ingest.ts'
export * from './items.ts'
export { type Issue, loadPack, PackLoadError, type PackRuntime } from './load.ts'
export * from './overrides.ts'
export * from './pack.ts'
export { formatSlideRange, parseSlideRange } from './slide-range.ts'
export { SLUG_RE, slugFromFileName } from './slug.ts'
export { levenshtein, normalizeText, similarity } from './text.ts'
export {
  type ConceptStat,
  computeStats,
  minimumQuotas,
  type PackContent,
  type PackStats,
  THRESHOLDS,
  type ValidationResult,
  validatePack,
  validatePackContent,
} from './validate.ts'
