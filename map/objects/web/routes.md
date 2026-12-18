---
type: object
cluster: web
universe: live
status: verified
verified: 2026-12-16 (working tree, no commits yet)
entity: apps/web/src/App.tsx
description: the app routes
---

# Web routes

`/` join (with the optional account button, T7.15: `apps/web/src/account/`), `/play/:code` phone, `/host/:code` big screen (1920×1080 scaled stage), `/dev/theme` playground, `/remote/:code` placeholder, and the **Studio hub** (T7.18, D98): `/studio` Home (the central menu: 3 categories, big buttons), `/studio/create/generate|import`, `/studio/play` and `/studio/play/history`, `/studio/options/ai|voice|players`, `/studio/local-ai` (local model manager and saved engines, belongs to Options > AI) and `/studio/sprites` (Options > Characters). Every Studio page sits in `studio/StudioLayout.tsx` + `StudioNav.tsx`; the menu is data in `studio/menu.ts`.

## Why this shape

One app, route-level code splitting: phones never download Phaser or Studio.

## Shape

- host: `HostRoute` → lobby / intro / `ModeHost` / results / `HostMap` (map) / `HostShop` (shop: map + ready count + timer, T6.2) / `HostBets` (bets: doodle poker table, tally when > 12 seats, T6.7) / podium; results add `PotBanner` ("won the pot +X"); phone: `PlayRoute` → name, lobby, `ModeController`, results (+ coins), `PhoneMap`, `PhoneShop` (T6.2), `PhoneBets` (T6.7; results `PotChip`), rank
- read aloud (T7.11, D81): `apps/web/src/tts/` + `HostTtsControls` (header and control strip) + Studio `TtsSettingsCard`; modes use `HostProps.speak` via `useReadAloud`; see `docs/tts.md`
- Studio Play (T7.18): `routes/StudioPlayRoute.tsx` → `StudioStartView` (`PackPicker`, `SessionSetupSection`, `TimeScaleSection`, `GameOptionsSection` = time scale, QTE, phone text, map, power-ups, all-in, bets, adapt, theme, characters, `StartBar`, `StartedBanner`), state in `use-session-setup.ts`, the `POST /api/sessions` body in the pure `session-body.ts`; packs via `use-packs.ts`; `PastSessions` on `/studio/play/history`
- Studio Create > Import (T7.18, D99): `ImportFlow` = `ImportDeckStep` (deck list from `GET /api/import/decks`, upload through `DeckUploadForm`) → `AgentPromptStep` (prompt from `GET /api/import/prompt`, `clipboard.ts`, bundle link `GET /api/import/bundle/<slug>`) → `ImportFilesStep` + `ImportResultView` (`POST /api/import`); pure `import.ts` (classify files, limits, `issuesToAgentText`, `composeAgentPrompt`), calls in `import-api.ts`
- Studio Options > AI models (T7.18, D100): `AiOptions` = `AiLocalSection` (status from the Local AI manager) → `AiOnlineSection` (`online-presets.ts`, `OnlineProviderForm`, `online-test.ts` → `POST /api/engines/test`) → `AiDefaultSection` (`default-choice.ts`, saved engines); settings in localStorage `afterparty.generator` through `use-gen-settings.ts` / `gen-settings-merge.ts`
- Studio "New pack" card (T7.1 part 2, T7.12/T7.13, D86): `apps/web/src/studio/NewPackCard.tsx` (upload, waiting decks) → `GenerateForm` (slide range, instructions, `ProviderFields`) → `GenerationJobs` (progress, cancel, error view; "Set up questions" only while the deck is still a draft without a job, `canSetUpDeck`); pure helpers `studio/generation.ts`, polling `use-generation.ts`, calls `/api/generate/*`; provider choice in localStorage `afterparty.generator` (keys only with "remember"; saved engines, T7.14, are one button each in `ProviderFields`, listed in `GET /api/generate`, managed on the Local AI page by `EnginesCard`); the shared `Field` (label + `aria-describedby` hint) is used by all Studio text fields; "Regenerate" on the selected pack prefills from `meta.generator`
- header bars: `HostHeader` (all host screens but a running round), `PhoneHeader` (every phone screen); Join and Studio use `TopBar` directly (D57)
- live pace (T7.16, D92): `host/PaceControl.tsx` (variants `stage` in `HostHeader`, `bar` in the in-round control strip, `remote` on `/remote/:code`), helpers `host/pace.ts` (format, `+`/`-` keys, next step); reads `GameSnapshot.pace`, sends `host:pace`; i18n `host.pace.*`, `remote.pace.*`

Citations: `apps/web/src/App.tsx:1`, `apps/web/src/routes/HostRoute.tsx:1`, `apps/web/src/routes/PlayRoute.tsx:1`, `apps/web/src/components/Stage.tsx:1`

## Connected to

- **joins:** [useGame](use-game.md), [registry](../modes/registry.md) web loaders, [theme](theme.md)
- **looks-like-but-is-not:** mode screens (they live in `modes/*/src/{host,controller}.tsx`)

## If you change this

- **Hits:** i18n keys (`apps/web/src/i18n/*.json`), bundle size check, room phase handling.
- **Does not hit:** server API shapes (unless the Studio route changes its request).

## Surfaces

| Surface | Role |
|---|---|
| people | use |

## See

- Source: `apps/web/src/App.tsx`
