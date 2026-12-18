# packages/generator: in-app pack generation contract

One job: turn an ingested deck (`content/packs/<slug>/ingest.json` + slides) into `pack.json` + `items/*.json` + `review.md` with a cloud (Anthropic, BYOK) or local (OpenAI-compatible: llama-server, Ollama, LM Studio, any custom server) vision model. Deterministic harness, no agent framework (D77, D79). CLI: `pnpm generate <slug> …` (`src/cli.ts`, usage in `src/cli-args.ts`).

## Modules

| Module | Job |
|---|---|
| `src/pipeline.ts` | `generatePack(options)`: plan → per batch draft/validate/repair/review → final ids, mcq balance, pack.json, files; progress events, cancel, step cache |
| `src/sample.ts` | `sampleItems(options)`: "Test on my deck" (T7.10): one draft call (+1 repair) over ≤ 3 text-rich included slides of an existing pack, using its concepts (`planFromPack`); no review, no cache, nothing written |
| `src/batch.ts` | one slide batch: draft → checks → repair loop (≤ `maxRepairs`) → review → fix/drop |
| `src/provider/` | `Provider` interface (`types.ts`), `anthropic.ts` (Messages API), `openai.ts` (chat completions, json_schema → json_object fallback), `http.ts` (timeout, retry/backoff on 408/429/5xx, AbortSignal, scrubbed `ProviderError`), `json-schema.ts` (Zod → JSON Schema subset per target) |
| `src/schemas.ts` | model output schemas derived from `@afterparty/pack-schema` (plan, draft items without id/origin, review findings) |
| `src/prompts/` | `sources.ts` reads the guide and the generate-pack/review-pack skills at runtime (no forked text); `build.ts` builds system prompts and step messages |
| `src/prompts/external.ts` | `buildExternalAgentPrompt({deck?})`: self-contained markdown prompt for another agent (Claude Code, Codex, opencode, chat) with only the deck bundle or PDF: whole guide + pack-format §3, §4, §6, §7 + import specifics (Studio Create → Import, pack-format §8); no repo commands |
| `src/items.ts` | draft → `Item`, in-memory validator run (`validatePackContent`) with the repairable warnings promoted |
| `src/pack-draft.ts`, `src/finalize-items.ts`, `src/batches.ts` | pure: plan normalisation, pack.json, concept pruning, arc, ids, answer balance, batch targets |
| `src/cache.ts`, `src/write.ts`, `src/review-md.ts` | step cache (`<pack>/.cache/generator/<key>/`), file output, review.md |

## Rules

- API keys: passed per provider instance, sent only as a request header, never logged, cached, stored or put in errors (`scrubSecrets`). The CLI reads them from env only.
- Never writes `overrides.json`, `ingest.json` or slides. Removes `items/<type>.json` of types the new run did not produce.
- Request shapes: Anthropic per the claude-api skill (API version `2026-10-21`, `output_config.format` json_schema, `fallbacks: "default"` + beta header on models that take it, no sampling params); OpenAI-compatible per the llama-server / Ollama docs (`image_url` data URIs, `response_format` json_schema wrapper). Check the docs again before changing them (agent rule 6).
- The prompt markdown is loaded from the repo root at runtime: a deployment (T7.7) must ship `docs/question-writing-guide.md`, `docs/pack-format.md` (external prompt) and `.claude/skills/{generate,review}-pack/SKILL.md`.

## Inputs
- Specs: [plan/overview.md](../../plan/overview.md) §8 v2, [docs/question-writing-guide.md](../../docs/question-writing-guide.md), [docs/pack-format.md](../../docs/pack-format.md); decisions D53, D77, D79
- Map: [content-pipeline](../../map/processes/content-pipeline.md)

## Check
`pnpm --filter @afterparty/generator test` (scripted fake provider for the pipeline, fake fetch / local HTTP server for the clients; never real APIs) and `typecheck`. Manual: `pnpm generate <slug> --provider openai --model <m> --base-url http://localhost:8080/v1` against a running llama-server.
