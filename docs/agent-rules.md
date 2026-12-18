# Agent rules: how to work in this repo

The binding rules for every agent (Claude Code, opencode, Codex, …). Entry point: [AGENTS.md](../AGENTS.md).

## Commands

| Command                                            | Purpose                                                              |
| -------------------------------------------------- | -------------------------------------------------------------------- |
| `pnpm install`                                     | install dependencies                                                 |
| `pnpm dev`                                         | server (port 2567) + web (port 5173) in watch mode                   |
| `pnpm check`                                       | lint + typecheck + unit tests: **must pass before a task is done**   |
| `pnpm ingest <pdf\|pptx> [--slug s] [--debug] [--force] [--ocr auto\|off\|force]` | PDF/PPTX → `content/packs/<slug>/ingest.json` + slides |
| `pnpm pack:validate <slug-or-dir>`                 | validate a pack                                                      |
| `pnpm generate <slug> [--provider anthropic\|openai] [--model m] [--base-url u] [--instructions f] [--slides 1-5,8]` | in-app generator (v2, T7.1): pack.json + items from ingest.json; key only from env `ANTHROPIC_API_KEY` / `OPENAI_API_KEY` |
| `pnpm bots --code ABCD --count 20`                 | headless bot players                                                 |
| `pnpm bots:host --pack <slug> [--modes a,b]`       | headless host: creates a session, presses Begin, logs phases        |
| `pnpm playtest`                                    | Playwright session on the example pack, screenshots per phase in `playtest-output/` (T1.12) |
| `pnpm build` / `pnpm start`                        | production build / run                                               |

## Golden rules

1. **No LLM calls at runtime** in v1. Modes use pack content and player input only.
2. **Server is authoritative.** Clients render state and send intents; all scoring on the server.
3. **No secrets in synced state.** Correct answers, other players' answers, drawing words and entry authors never go into `state.modeView` before their reveal phase. Use `privateView` / `sendHost`. Each mode has a test for this.
4. **Pack access only through `@afterparty/pack-schema`** (`loadPack`, `validatePack`). Never read pack JSON ad hoc.
5. **Pure logic first.** Mode rules, scoring and the director are pure functions with Vitest tests; the server only wires them up.
6. **Never guess library APIs.** Several dependencies had major releases recently (Colyseus 0.18 with `@colyseus/sdk` as the client, Phaser 4, Vite 8, TypeScript 7, Zod 4, React 19). Check `node_modules/<pkg>/**/*.d.ts` or the official docs. Do not copy code from tutorials for older versions.
7. **Licenses:** dependencies must be MIT, Apache-2.0, BSD, ISC or similar permissive licenses; **no AGPL/GPL** (e.g. no MuPDF). Assets: CC0, CC-BY or OFL only, added through the `add-asset` skill and listed in `assets/CREDITS.md`. New dependency → add a row to the stack table in [plan/stack.md](../plan/stack.md).
8. **All user-facing strings through i18next** (`t('key')`); mode strings live in `modes/<id>/src/i18n/en.json`.
9. **Projector and phone rules** ([docs/game-modes.md](game-modes.md) "Shared rules"): font minimums, colour + shape, tap targets ≥ 48 px, check 1280×720 and 360×640.
10. **Validate every message and HTTP body with Zod** on the server; respect the rate and size limits in docs/architecture.md §12.
11. **Don't invent features.** If something is unspecified, pick the simplest option consistent with these rules and record it in [plan/decisions.md](../plan/decisions.md).
12. **Git:** commit or push only when the user asks.
13. **Never wait longer than 270 s between model calls** (Anthropic prompt cache TTL is 5 min): no `ScheduleWakeup`, foreground Bash `timeout`, `sleep` or `Monitor` timeout above 270 s. Enforced by the PreToolUse hook `.claude/hooks/cap-wait.mjs`.

## Code style

- TypeScript strict, ESM everywhere, no `any` (use `unknown` + Zod).
- Formatting and lint by Biome (`pnpm format`).
- File names kebab-case; React components PascalCase exports; one component per file in `apps/web`.
- Tests next to the code: `foo.ts` + `foo.test.ts`.
- Small modules; prefer plain functions over classes (except Colyseus Schema classes).
