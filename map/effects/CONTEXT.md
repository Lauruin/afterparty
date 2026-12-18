# effects: changing X? open these cards

| If you are changing | Open first | Also expect to touch |
|---|---|---|
| the pack format or an item type | [item](../objects/pack/item.md), [pack](../objects/pack/pack.md) | `docs/pack-format.md`, validator, generate/review playbooks, `packages/generator/src/schemas.ts`, modes consuming that type |
| the in-app generator (providers, prompts, pipeline) | [content-pipeline](../processes/content-pipeline.md) | `packages/generator/CONTEXT.md`, Studio generation flow, the guide/playbook headings it reads |
| the Studio generation routes, job queue or "New pack" card | [content-pipeline](../processes/content-pipeline.md) (Studio flow), [routes](../objects/web/routes.md) | `apps/server/src/generate/`, `apps/web/src/studio/generation.ts`, `docs/architecture.md` §9, both i18n files |
| the local model manager (presets, downloads, llama-server, "Local AI" page), saved external engines (T7.14) | [content-pipeline](../processes/content-pipeline.md) (Local model manager), [routes](../objects/web/routes.md) | `apps/server/src/local-ai/`, `apps/server/src/engines/`, the `engine` provider in `generate/requests.ts` + `runners.ts`, `apps/web/src/studio/local-ai.ts` + `LocalAi*Card.tsx` + `engines*.ts` + `EnginesCard.tsx`, `packages/generator/src/sample.ts`, `apps/server/README.md` env table, both i18n files |
| the Studio menu structure (hub, nav, routes), Play/Create/Options pages | [routes](../objects/web/routes.md) | `apps/web/src/studio/menu.ts`, `StudioLayout.tsx`, `App.tsx` routes, `routes/Studio*Route.tsx`, `session-body.ts` (POST /api/sessions), both i18n files (`studio.nav|menu|home|playPage|createPage|import|agent|optionsPage|optionsAi`), `apps/web/CONTEXT.md` |
| import a pack from another agent (prompt, bundle, `/api/import*`, `generator.by`) | [content-pipeline](../processes/content-pipeline.md) (Import from another agent), [pack](../objects/pack/pack.md) | `apps/server/src/pack-import/`, `packages/generator/src/prompts/external.ts`, `docs/pack-format.md` §3 + §8, `docs/architecture.md` §9 + §12, `apps/web/src/studio/import*.ts` + `Import*.tsx`, the guide headings it reads |
| ingest / block extraction | [ingest](../objects/pack/ingest.md) | label-it, spot-the-mistake, existing packs (re-ingest) |
| synced room state or room phases | [GameState](../objects/room/game-state.md) | `apps/web/src/net/snapshot.ts`, host/phone phase switches, bots, state-key test |
| a client message or the session setup | [messages](../objects/room/messages.md) | `GameRoom.dispatch`, web `send` calls, Studio, architecture.md §5 |
| join, reconnect, kick, pause | [GameRoom](../objects/room/game-room.md) | `use-game.ts`, `game-room.test.ts` |
| round timing, scoring flow, results, session JSON | [round runner](../objects/room/round-runner.md) | every mode, `round-runner.test.ts` |
| which modes/items Auto picks | [session plan](../objects/room/session-plan.md) | `plan.test.ts`, intro reason i18n keys |
| the mode interface | [ModeServer](../objects/modes/mode-server.md) | all 7 `modes/*/src/server.ts`, round runner |
| one mode's rules | [mode package](../objects/modes/mode-package.md) | only that folder + `docs/game-modes.md` |
| adding/removing a mode | [registry](../objects/modes/registry.md), [add-a-mode](../processes/add-a-mode.md) | catalogue flag, Studio |
| the sprite pack format, store or rendering | [sprite packs](../objects/web/sprite-packs.md) | `packages/sprites/CONTEXT.md`, `apps/server/src/sprites.ts` + tests, `apps/web/src/sprites/`, `packages/theme/src/sprites/` + `StickFigure.tsx` + `phaser/textures.ts`, `GameState.spritePack`, `snapshot.ts`, `docs/art-direction.md`, both i18n files |
| look, components, figures | [theme](../objects/web/theme.md) | all mode views, `/dev/theme` |
| player accounts (store, login, XP award, export/import) or the XP/level/unlock rules | [accounts](../objects/room/accounts.md) | `apps/server/src/accounts/`, `game-room.ts` (join link, `avatar:set`, `final` award), `packages/theme/src/stickman/progress.ts` (shared with the device profile), `apps/web/src/account/`, README privacy note, both i18n files |
| a screen or route | [routes](../objects/web/routes.md), [useGame](../objects/web/use-game.md) | `apps/web/src/i18n/{en,de}.json` |

## Pointing in from outside the tree

Not referenced by anything inside the repo, so they break silently:
- `.devcontainer/install-skills.sh` copies skills into `~/.claude/skills`, `~/.agents/skills`, `~/.hermes/skills` (agent tooling outside the repo).
- Local demo servers may run from snapshot copies in `/tmp/afterparty-*` with `CONTENT_DIR=/workspace/content`; they read `content/packs/` live.
- `MODELS_DIR` (default `<repo>/models`, gitignored): downloaded GGUF models, llama-server builds, `local-ai.json` (T7.10); a llama-server child process on 127.0.0.1:8181 (or a free port) while it runs.
- Browser localStorage keys `afterparty.*` (name, player tokens, host secrets, mute, language, `afterparty.profile` = XP and look, T7.8; `afterparty.account` = login token + cached account view, T7.15) on players' devices.
- `content/engines.json` (T7.14, D93): saved external engines incl. their API keys, mode 0600, gitignored; the keys are never sent to the browser.
- `content/accounts.json` (T7.15): player accounts (password hashes, token hashes), mode 0600, gitignored; read once at server start.
