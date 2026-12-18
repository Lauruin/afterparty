import { SLUG_RE } from '@afterparty/pack-schema'
import { z } from 'zod'

/** Presenter instructions (T7.12); the same cap as `meta.generator.instructions`. */
export const MAX_INSTRUCTIONS = 4000

export const jobIdSchema = z.string().regex(/^[A-Za-z0-9_-]{12}$/)

export const httpUrl = z
  .string()
  .trim()
  .max(300)
  .refine((s) => {
    try {
      const u = new URL(s)
      return (u.protocol === 'http:' || u.protocol === 'https:') && !u.username && !u.password
    } catch {
      return false
    }
  }, 'expected an http(s) URL without credentials')

/** Model names as servers spell them: `qwen3-vl:8b`, `Qwen/Qwen3-VL-8B-GGUF`, `claude-sonnet-5-5`. */
export const modelName = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9._:/@+-]{1,200}$/)

const apiKey = z.string().trim().min(8).max(400)

/**
 * The model backend of one job (D53, D77). `managed` = the built-in llama-server (T7.10), `engine` = a saved external one (T7.14).
 * Keys live only in this parsed object, which only the job's provider closure keeps.
 */
export const providerConfigSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('anthropic'), apiKey, model: modelName.optional() }),
  z.strictObject({ kind: z.literal('ollama'), baseUrl: httpUrl, model: modelName }),
  z.strictObject({
    kind: z.literal('openai'),
    baseUrl: httpUrl,
    model: modelName,
    apiKey: apiKey.optional(),
  }),
  z.strictObject({ kind: z.literal('managed') }),
  /** A saved external engine (T7.14, D93): address, model and key stay on the server. */
  z.strictObject({ kind: z.literal('engine'), engineId: z.string().regex(/^[a-f0-9]{12}$/) }),
])

export type ProviderConfig = z.infer<typeof providerConfigSchema>
export type ProviderKind = ProviderConfig['kind']

/** Body of `POST /api/generate/jobs`: generate (or regenerate) the pack of an ingested deck. */
export const startBodySchema = z.strictObject({
  slug: z.string().regex(SLUG_RE),
  instructions: z.string().max(MAX_INSTRUCTIONS).optional(),
  /** Slides that generate items (T7.13); absent or empty = all. */
  slides: z.array(z.int().min(1).max(999)).max(999).optional(),
  provider: providerConfigSchema,
})

export type StartBody = z.infer<typeof startBodySchema>

/**
 * The `/v1` base of an OpenAI-compatible server. Ollama is usually given as its root
 * (`http://localhost:11434`), so `/v1` is added for it; a pasted `/chat/completions` is dropped.
 */
export function openAiBaseUrl(url: string, kind: 'ollama' | 'openai'): string {
  const u = new URL(url)
  let path = u.pathname.replace(/\/+$/, '').replace(/\/chat\/completions$/, '')
  if (kind === 'ollama' && !/\/v1$/.test(path)) path = `${path}/v1`
  return `${u.origin}${path}`
}
