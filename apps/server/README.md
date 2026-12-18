# @afterparty/server

Colyseus 0.18 game server + HTTP API + static file serving (production). Built in M1 (T1.1, T1.5).
Spec: [docs/architecture.md](../../docs/architecture.md) §3–§5, §9–§12.

Built from `@colyseus/core` + `@colyseus/ws-transport` on a plain `node:http` server (no Express,
no umbrella `colyseus` package). Our HTTP handler runs first; only `/matchmake/*` and
`/__healthcheck` are passed on to Colyseus.

## Environment

| Variable          | Default         | Meaning                                                                  |
| ----------------- | --------------- | ------------------------------------------------------------------------ |
| `PORT`            | `2567`          | HTTP + WebSocket port (binds `0.0.0.0`)                                  |
| `PUBLIC_URL`      | –               | Base of the join URL; else `http://<first LAN IPv4>:<PORT>`              |
| `CONTENT_DIR`     | `<repo>/content`| Packs in `CONTENT_DIR/packs/<slug>`, or `CONTENT_DIR/<slug>` if no `packs/` |
| `STUDIO_PASSWORD` | –               | Basic-auth password for Studio endpoints from other machines             |
| `LOG_LEVEL`       | `info`          | `debug` shows dropped/invalid messages                                   |
| `TRUST_PROXY`     | loopback only   | proxies whose `X-Forwarded-For` names the client for rate limits (IPs, CIDRs or `private`) |
| `AFTERPARTY_OCR_DIR` | `<repo>/.cache/tesseract` | OCR language data for Studio uploads (as `pnpm ingest`); without it and without network the first OCR attempt waits 120 s, then the deck is read without OCR |
| `MODELS_DIR`      | `<repo>/models` | Local model manager (T7.10): GGUF models, llama-server builds, `local-ai.json` (gitignored) |
| `LLAMA_SERVER_PATH` | –             | A llama-server you installed; wins over a downloaded one and one on `PATH` |
| `OLLAMA_URL`      | `http://127.0.0.1:11434` | Ollama root for the "vision models in Ollama" list         |

## Layout

- `src/index.ts` entry; `src/server.ts` boots Colyseus + HTTP (`startServer`, used by tests too)
- `src/http.ts` API routes, `src/static.ts` web app + SPA fallback, `src/packs.ts` pack store
- `src/studio-auth.ts` localhost-or-Basic-auth gating, `src/net.ts` join URL
- `src/http-util.ts` shared HTTP helpers (`HttpError`, `sendJson`, `readJsonBody`, `requireStudio`), `src/rate-limit.ts` per-address token buckets
- `src/generate/` Studio pack generation (T7.1, D86): `routes.ts` (upload, start, cancel, poll), `jobs.ts` (one-at-a-time queue), `runners.ts` (ingest/generate work, provider choice), `upload.ts` (size + magic bytes), `requests.ts` (Zod), `errors.ts` (scrubbed job errors), `decks.ts`
- `src/pack-import/` pack import from another agent (pack-format §8): `routes.ts` (`/api/import/*`), `files.ts` (name classification, safe JSON parse), `normalize.ts` (meta overwrite, origin), `zip.ts` (limits before inflating), `body.ts` (Zod, raw body), `commit.ts` (staging, `validatePack`, commit with rollback), `bundle.ts` (deck zip, streamed), `decks.ts`
- `src/local-ai/` local model manager (T7.10, D80): `presets.ts` (D53 presets), `hardware.ts` (RAM/CPU/disk/GPU, recommendation), `remote.ts` (Hugging Face + GitHub metadata), `download.ts` (Range resume, sha256, cancel), `installs.ts` (model + llama-server install, disk check), `archive.ts` (tar/zip extraction, path-safe), `store.ts` (models dir, manifests, settings), `runtime.ts` (llama-server child process), `ollama.ts`, `manager.ts` (state, managed provider, test on my deck), `routes.ts` (`/api/local-ai/*`)
- `src/game/game-room.ts` the `GameRoom`; `state.ts` synced schema; `messages.ts` Zod schemas;
  `mode-runtime.ts` the `ModeRuntime` plug-in interface; `round-runner.ts` runs planned rounds (director → intro → mode phases → results → final)
