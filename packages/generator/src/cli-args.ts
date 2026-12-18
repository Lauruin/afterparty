import { parseArgs } from 'node:util'
import type { Effort } from './provider/anthropic.ts'
import type { ProviderId } from './provider/types.ts'

export const USAGE = `Usage: pnpm generate <slug> [--provider anthropic|openai] [--model <id>] [--base-url <url>]
       [--instructions <file>] [--slides 1-5,8] [--batch-size 4] [--effort low|medium|high|xhigh|max]
       [--no-review] [--no-cache]
Keys come from the environment only: ANTHROPIC_API_KEY (anthropic) or OPENAI_API_KEY (openai,
optional for local servers such as llama-server or Ollama).`

export type CliOptions = {
  slug: string
  provider: ProviderId
  model?: string
  baseUrl?: string
  apiKey?: string
  instructionsFile?: string
  /** Raw range text, parsed once the deck's slide count is known. */
  slides?: string
  batchSize?: number
  effort?: Effort
  review: boolean
  cache: boolean
}

const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'] as const

/** Parses argv (without node and script) and the environment. Never reads a key from argv. */
export function parseCliArgs(
  argv: string[],
  env: Record<string, string | undefined>,
): { ok: true; options: CliOptions } | { ok: false; error: string } {
  let parsed: ReturnType<typeof parseArgs>
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        provider: { type: 'string', default: 'anthropic' },
        model: { type: 'string' },
        'base-url': { type: 'string' },
        instructions: { type: 'string' },
        slides: { type: 'string' },
        'batch-size': { type: 'string' },
        effort: { type: 'string' },
        'no-review': { type: 'boolean', default: false },
        'no-cache': { type: 'boolean', default: false },
      },
    })
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
  const { values, positionals } = parsed
  const str = (k: string) => {
    const v = values[k]
    return typeof v === 'string' ? v : undefined
  }
  const [slug] = positionals
  if (!slug || positionals.length > 1) return { ok: false, error: 'expected exactly one pack slug' }
  const provider = str('provider')
  if (provider !== 'anthropic' && provider !== 'openai') {
    return { ok: false, error: `--provider must be anthropic or openai, not "${provider}"` }
  }
  const model = str('model')
  if (provider === 'openai' && !model) {
    return { ok: false, error: '--model is required for --provider openai (e.g. qwen3-vl:8b)' }
  }
  const apiKey = provider === 'anthropic' ? env.ANTHROPIC_API_KEY : env.OPENAI_API_KEY
  if (provider === 'anthropic' && !apiKey) {
    return {
      ok: false,
      error: 'set ANTHROPIC_API_KEY in the environment (never pass keys as arguments)',
    }
  }
  let batchSize: number | undefined
  const bs = str('batch-size')
  if (bs !== undefined) {
    batchSize = Number(bs)
    if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > 20) {
      return { ok: false, error: '--batch-size must be an integer from 1 to 20' }
    }
  }
  const effort = str('effort')
  if (effort !== undefined && !(EFFORTS as readonly string[]).includes(effort)) {
    return { ok: false, error: `--effort must be one of ${EFFORTS.join(', ')}` }
  }
  const options: CliOptions = {
    slug,
    provider,
    review: values['no-review'] !== true,
    cache: values['no-cache'] !== true,
  }
  if (model) options.model = model
  const baseUrl = str('base-url')
  if (baseUrl) options.baseUrl = baseUrl
  if (apiKey) options.apiKey = apiKey
  const instructions = str('instructions')
  if (instructions) options.instructionsFile = instructions
  const slides = str('slides')
  if (slides) options.slides = slides
  if (batchSize !== undefined) options.batchSize = batchSize
  if (effort) options.effort = effort as Effort
  return { ok: true, options }
}
