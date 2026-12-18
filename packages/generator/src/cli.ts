import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseSlideRange } from '@afterparty/pack-schema'
import { type CliOptions, parseCliArgs, USAGE } from './cli-args.ts'
import { GeneratorInputError, readIngest } from './deck.ts'
import { GenerationCancelled, GenerationFailed, type ProgressEvent } from './events.ts'
import { generatePack } from './pipeline.ts'
import { REPO_ROOT } from './prompts/sources.ts'
import { createAnthropicProvider } from './provider/anthropic.ts'
import { ProviderError } from './provider/http.ts'
import { createOpenAiProvider } from './provider/openai.ts'
import { scrubSecrets } from './provider/scrub.ts'
import type { Provider } from './provider/types.ts'

function makeProvider(o: CliOptions): Provider {
  if (o.provider === 'anthropic') {
    return createAnthropicProvider({
      apiKey: o.apiKey ?? '',
      ...(o.model ? { model: o.model } : {}),
      ...(o.baseUrl ? { baseUrl: o.baseUrl } : {}),
      ...(o.effort ? { effort: o.effort } : {}),
    })
  }
  return createOpenAiProvider({
    model: o.model ?? '',
    ...(o.baseUrl ? { baseUrl: o.baseUrl } : {}),
    ...(o.apiKey ? { apiKey: o.apiKey } : {}),
  })
}

function describe(e: ProgressEvent): string {
  const tokens = `${e.usage.inputTokens} in / ${e.usage.outputTokens} out`
  switch (e.type) {
    case 'step':
      return e.batch === 0
        ? `[${e.step}] (${tokens})`
        : `[${e.step}] batch ${e.batch}/${e.batches}, slides ${e.slides.join(', ')} (${tokens})`
    case 'batch':
      return `batch ${e.batch}/${e.batches} done: ${e.kept} items, ${e.dropped} dropped${e.cached ? ' (cached)' : ''}`
    case 'done':
      return `done: ${e.items} items, ${e.dropped} dropped (${tokens})`
  }
}

async function main(): Promise<number> {
  const args = parseCliArgs(process.argv.slice(2), process.env)
  if (!args.ok) {
    console.error(`${args.error}\n\n${USAGE}`)
    return 2
  }
  const o = args.options
  const packDir = join(REPO_ROOT, 'content', 'packs', o.slug)
  const ingest = readIngest(packDir)
  let slides: number[] | undefined
  if (o.slides) {
    const parsed = parseSlideRange(o.slides, ingest.pageCount)
    if (!parsed) {
      console.error(`Invalid --slides "${o.slides}" (deck has ${ingest.pageCount} slides)`)
      return 2
    }
    slides = parsed
  }
  let instructions: string | undefined
  if (o.instructionsFile) {
    if (!existsSync(o.instructionsFile)) {
      console.error(`Instructions file not found: ${o.instructionsFile}`)
      return 2
    }
    instructions = readFileSync(o.instructionsFile, 'utf8')
  }

  const controller = new AbortController()
  process.once('SIGINT', () => {
    console.error('\nCancelling (finished steps stay cached; run again to resume)…')
    controller.abort()
    process.once('SIGINT', () => process.exit(130))
  })

  const provider = makeProvider(o)
  console.log(`Generating ${o.slug} with ${provider.id} / ${provider.model}`)
  const result = await generatePack({
    packDir,
    provider,
    ...(o.provider === 'openai' && o.baseUrl ? { endpoint: o.baseUrl } : {}),
    ...(instructions ? { instructions } : {}),
    ...(slides ? { slides } : {}),
    ...(o.batchSize ? { batchSize: o.batchSize } : {}),
    review: o.review,
    cache: o.cache,
    signal: controller.signal,
    onProgress: (e) => console.log(describe(e)),
  })
  const { errors, warnings } = result.validation
  console.log(
    `Wrote ${packDir}: ${result.items.length} items, ${result.dropped.length} dropped, ` +
      `validator ${errors.length} errors / ${warnings.length} warnings (see review.md)`,
  )
  for (const e of errors) console.error(`ERROR: ${e.message}`)
  return errors.length > 0 ? 1 : 0
}

main().then(
  (code) => {
    process.exitCode = code
  },
  (e: unknown) => {
    if (e instanceof GenerationCancelled) {
      console.error('Cancelled.')
      process.exitCode = 130
      return
    }
    const known =
      e instanceof GeneratorInputError ||
      e instanceof GenerationFailed ||
      e instanceof ProviderError
    const msg = e instanceof Error ? (known ? e.message : (e.stack ?? e.message)) : String(e)
    console.error(scrubSecrets(msg, [process.env.ANTHROPIC_API_KEY, process.env.OPENAI_API_KEY]))
    process.exitCode = 1
  },
)
