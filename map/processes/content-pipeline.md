---
type: process
status: verified
verified: 2026-12-17 (working tree)
consumes: []
produces: [../objects/pack/ingest.md, ../objects/pack/pack.md, ../objects/pack/item.md]
description: PDF in content/inbox → validated, reviewed pack
---

# content-pipeline

A presentation PDF becomes a playable, reviewed pack.

## Input → Movement → Output

A PDF in `content/inbox/`. Ingest extracts pages and blocks; an agent writes `pack.json` and `items/*.json` following the question-writing guide; the validator and an independent reviewer check it. Output: `content/packs/<slug>/` that `loadPack` accepts.

## Why this shape

The AI step sits between two deterministic checks (ingest before, validator after), so wrong quotes or broken references never reach a game.

## Steps

1. `pnpm ingest content/inbox/<name>.pdf|.pptx --slug <slug>` (`packages/ingest/src/cli.ts`); refuses to overwrite without `--force`. PPTX goes through LibreOffice and also yields speaker notes; slides without text are OCRed (tesseract.js, `--ocr`).
2. Generate per [`.claude/skills/generate-pack/SKILL.md`](../../.claude/skills/generate-pack/SKILL.md) and [docs/question-writing-guide.md](../../docs/question-writing-guide.md).
3. `pnpm pack:validate <slug>` (`packages/pack-schema/src/validate.ts:426`): 0 errors.
4. Review in a fresh agent per [`.claude/skills/review-pack/SKILL.md`](../../.claude/skills/review-pack/SKILL.md) → `review.md`; fix critical/major.

**In-app variant (v2, T7.1, D77/D79):** steps 2-4 run as one deterministic harness, `generatePack` in `packages/generator/src/pipeline.ts` (CLI `pnpm generate <slug>`): text-only concept plan → per slide batch draft (slide images + blocks, schema-constrained JSON) → in-memory validator (`validatePackContent`) → repair ≤ 2 → independent review call → fix/drop → `pack.json` + `items/*.json` + `review.md`. The prompts are the same guide and playbook markdown, read at runtime (`src/prompts/sources.ts`); finished steps are cached in `<pack>/.cache/generator/<key>/`. Never writes `overrides.json`.

**Studio flow (T7.1 part 2, D86):** `apps/server/src/generate/` (routes under the Studio auth): `POST /api/generate/upload` (raw body, ≤ 100 MB, magic bytes, slug via `slugFromFileName` in pack-schema) → ingest job (`@afterparty/ingest`, OCR auto, PPTX via LibreOffice) → `POST /api/generate/jobs` (Zod body: slug, instructions, slides, provider anthropic/ollama/openai/managed) → `generatePack`; one job at a time in an in-memory queue (`jobs.ts`), progress by polling `GET /api/generate`, cancel `POST /api/generate/jobs/:id/cancel`. The BYOK key lives only in the job's closure; errors are scrubbed (`errors.ts`). Ingest writes into a hidden staging folder `<packs>/.upload-<slug>-<hex>` and replaces an older draft only on success (its `.cache` moves along); cancel reaches ingest through the job signal (between slides, OCR start, LibreOffice). A failed OCR start (no network for the language data) is remembered for 10 min per server (`ocr-start.ts`, D90), so later uploads do not wait 120 s again. Upload needs `content-type: application/octet-stream`; every Studio POST from another site is refused and loopback trust needs a local `Host` (`studio-auth.ts`, D87).

**Local model manager (T7.10, D80):** `apps/server/src/local-ai/` (routes `/api/local-ai/*`, Studio auth): presets (`presets.ts`, D53) → GGUF + mmproj from Hugging Face into `MODELS_DIR` (revision pinned in `<preset>/manifest.json`, Range resume, sha256 from the Hub API, `download.ts`/`installs.ts`), llama-server from the pinned llama.cpp release (GitHub digest, `.tar.gz`/`.zip` extracted by `archive.ts`) or `LLAMA_SERVER_PATH`/PATH, child process `runtime.ts` (127.0.0.1, `/health`, log tail, stopped on shutdown; `ensure()` calls are serialized; the child env has no `*_API_KEY`/`*_TOKEN`/`*PASSWORD` variables; archive links become hard links, never symlinks). While a managed generation job is queued or running, or "Test on my deck" runs, the manager refuses (409) anything that would stop or switch llama-server, and a managed job is refused while a test runs (D88: `generationUsesModel` from `queue.someActive`, `sampleRunning`). `managed()` = the generator's `managed` provider (starts llama-server on demand); "Test on my deck" = `sampleItems` in `packages/generator` (one draft call over ≤ 3 slides, nothing written).

**External engines (T7.14, D93):** `apps/server/src/engines/` (routes `/api/engines*`, Studio auth): `schema.ts` (kinds ollama/llamacpp/lmstudio/other, `engineUrls`, Zod bodies, `engineView` without key), `store.ts` (`<content>/engines.json`, 0600, serialised atomic writes, ≤ 10, unique names; a saved key follows its address only), `probe.ts` ("Test connection": model list from `/api/tags` or `/v1/models`, one text request, one request with a 64x64 red PNG to see whether the model sees images; no redirects, errors scrubbed). A saved engine is the generation provider `{kind: 'engine', engineId}` (`resolveProvider` looks it up through `RunnerDeps.engines`, so address and key never travel through the job body) and the `engineId` of `POST /api/local-ai/test` (no llama-server, no download). `GET /api/generate` lists the engines (no keys) so the form shows them as choices.

**Import from another agent (T7.18, D99):** `apps/server/src/pack-import/` (routes under the Studio auth): `GET /api/import/decks` (folders with a valid `ingest.json`), `GET /api/import/prompt?slug=` (`buildExternalAgentPrompt` in `packages/generator/src/prompts/external.ts`: the question guide + pack-format §3/4/6/7 read at runtime + static text, no Claude-Code-only steps), `GET /api/import/bundle/<slug>` (zip: `ingest.json`, slides, README), `POST /api/import?slug=&commit=&replace=` (JSON files, one combined JSON, or a zip). `files.ts` classifies names (never used as paths), `normalize.ts` overwrites `meta.slug/sourceFile/pdfSha256/createdAt` and sets `generator.by = 'import'`, `zip.ts`/`body.ts`/`budget.ts` hold the limits, `commit.ts` stages in `<packs>/.import-<random>`, runs `validatePack` (the same code as `pnpm pack:validate`) and only then moves items first and `pack.json` last with a backup and rollback. A running generation job for the slug (`isBusy`) refuses it; the deck must exist already (upload first). The Studio side is Create > Import (`ImportFlow`).

## If you change this

- **Hits:** [Pack](../objects/pack/pack.md) format, the validator, both playbooks (also the in-app generator's system prompts: renamed headings fail `packages/generator/src/prompts/sources.test.ts`), `docs/pack-format.md`.
- **Does not hit:** running rooms (packs are loaded at session creation).

## See

- Objects: [ingest](../objects/pack/ingest.md), [pack](../objects/pack/pack.md), [item](../objects/pack/item.md)
- Source: `packages/ingest/src/ingest.ts`, `packages/generator/src/pipeline.ts`, `apps/server/src/generate/routes.ts`, `apps/server/src/pack-import/routes.ts`
