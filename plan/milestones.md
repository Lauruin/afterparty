# Milestones and tasks

The task list M0–M7 with status markers; the next task is the first open one whose milestone gate is passed. Part of the plan ([CONTEXT.md](CONTEXT.md)); section numbers (§) are kept from the former single PLAN.md.

## 9. Milestones and tasks

Size: **S** ≤ half a day, **M** ≤ 2 days, **L** > 2 days (split it if possible).

### M0: Content contract (prove that the questions are good before building games)

- [x] **T0.1 Tooling setup** (S)
  - _Goal:_ working pnpm monorepo with TypeScript, Biome and Vitest.
  - _Steps:_
    1. Root `package.json` already exists. Add devDependencies at root: `pnpm add -Dw typescript @biomejs/biome vitest @types/node`.
    2. Create `tsconfig.base.json`: `strict: true`, `module: "NodeNext"` for Node packages (web uses Vite's bundler resolution in its own tsconfig), `target: "ES2023"`, `noUncheckedIndexedAccess: true`, `verbatimModuleSyntax: true`.
    3. `pnpm biome init`, then set: indent 2 spaces, line width 100, single quotes, no semicolons (pick once, record in §12).
    4. Root scripts: `"lint": "biome check ."`, `"format": "biome check --write ."`, `"typecheck": "pnpm -r typecheck"`, `"test": "pnpm -r test"`, `"check": "pnpm lint && pnpm typecheck && pnpm test"`.
    5. Each package gets `typecheck: "tsc --noEmit"` and `test: "vitest run --passWithNoTests"`.
  - _Done when:_ `pnpm check` passes on the empty packages.

- [x] **T0.2 `@afterparty/pack-schema`** (M)
  - _Goal:_ Zod schemas for `ingest.json`, `pack.json`, every item type and `overrides.json`, exactly as in [docs/pack-format.md](../docs/pack-format.md).
  - _Steps:_
    1. `packages/pack-schema/src/ingest.ts`, `pack.ts`, `items.ts` (one schema per item type plus a discriminated union on `type`), `overrides.ts`.
    2. `src/load.ts`: `loadPack(dir)` reads `pack.json`, all `items/*.json`, `overrides.json` (if present) and `ingest.json`, then returns a merged `PackRuntime` with items whose `status` is `disabled` filtered out (keep them in a separate list for Studio).
    3. `src/validate.ts`: `validatePack(dir) → { errors: Issue[], warnings: Issue[], stats }`. Implement **every rule** in pack-format.md §6.
    4. `scripts/emit-json-schema.ts` writes `pack-schema/generated/*.schema.json` via `z.toJSONSchema` (used later for structured outputs and by editors).
    5. Unit tests: a valid minimal pack fixture and at least one failing fixture per validation rule.
  - _Done when:_ tests cover every rule in §6 and pass.

- [x] **T0.3 `@afterparty/ingest` CLI** (M)
  - _Goal:_ `pnpm ingest <pdf> [--slug <slug>] [--out <dir>] [--force] [--debug]` produces `content/packs/<slug>/ingest.json` (or `<dir>/ingest.json` with `--out`) + `slides/NNN.png` (1600 px wide) + `slides/NNN.webp` (800 px wide, for phones).
  - _Steps:_
    1. Use `unpdf`: `getDocumentProxy` for the pdf.js document, `page.getTextContent()` for text items, `renderPageAsImage` with `@napi-rs/canvas` for rendering. Check the unpdf README for the exact signatures.
    2. Convert pdf.js text items into **blocks** with normalised bounding boxes (0..1, origin top-left) using the merging algorithm in pack-format.md §2.2.
    3. `sha256` of the PDF → `pdfSha256`. If a pack with the same hash exists and `--force` is not set, stop with a message.
    4. Duplicate detection (slide builds/animations): a 64-bit difference hash via sharp (resize 9×8 grayscale). Mark `dupOf: <index>` if the Hamming distance is ≤ 4 **and** the text of page N is a prefix of, or equal to, the text of page N+1. Mark the _earlier_ page as the duplicate (the last build step is the complete slide).
    5. `hasTextLayer = blocks.length > 0`. If fewer than 50% of pages have a text layer, print a warning that label and spot-the-mistake modes will be limited (scanned PDF).
    6. Palette: `node-vibrant` on the first 10 non-duplicate slides → `deckPalette: string[]` (hex), used by the theme's adaptive accent.
  - _Done when:_ running on the example deck (T0.5) produces correct blocks (visually check 3 slides by drawing the bboxes onto the PNG with a `--debug` flag that writes `slides/NNN.debug.png`).

- [x] **T0.4 Validator CLI** (S)
  - _Goal:_ `pnpm pack:validate <slug-or-dir>` (a slug resolves to `content/packs/<slug>`) prints errors, warnings and stats (counts per type, difficulty split, Bloom split, correct-answer position histogram) and exits 1 on errors.
  - _Done when:_ works on fixtures; output is readable in a terminal.

- [x] **T0.5 Example deck** (S)
  - _Goal:_ a self-made, license-free example deck we can commit and use in tests.
  - _Steps:_ write `content/examples/bike-gears/deck.html` (10 to 14 slides, 16:9, CSS page size 1280×720): a topic with a process, a labelled diagram (inline SVG with real `<text>` labels so the PDF keeps a text layer), a table, a chart, some terms. Suggested topic: "How bicycle gears work". ~~Render with Playwright~~ **Changed:** built directly with pdf-lib (`content/examples/bike-gears/build.ts`, `pnpm example:build`) because the firewall blocks Playwright's browser download (D16).
  - _Done when:_ `deck.pdf` exists and ingest extracts the diagram labels as separate blocks.

- [x] **T0.6 Generate and review the example pack** (M)
  - _Steps:_ run `pnpm ingest content/examples/bike-gears/deck.pdf --out content/examples/bike-gears/pack`, then the skill `generate-pack` on that directory, then `review-pack`, fix issues, validate.
  - _Done when:_ validator has 0 errors; review has 0 `critical` findings; the pack contains at least one item of every type in pack-format.md.

- [ ] **T0.7 Real deck check with the user** (S, **human checkpoint**)
  - _Steps:_ ask the user for a real deck (ideally with a schematic). Run ingest → generate → review. Show the user 15 random items (mixed types) with their slides.
  - _Done when:_ the user says the quality is good enough. Record the feedback in §14 and, if needed, update the question-writing guide.

**M0 Gate:** T0.1 to T0.7 done; user approved question quality.

### M1: Core loop (lobby, Pop Quiz, scoreboard, basic report)

- [x] **T1.1 Server skeleton** (M). `apps/server`: Colyseus 0.18 server plus HTTP routes (see architecture §9). Env: `PORT` (default 2567), `PUBLIC_URL` (optional), `CONTENT_DIR` (default `<repo>/content`), `STUDIO_PASSWORD` (optional). `/api/health` returns `{ ok: true, version }`. In production, serve `apps/web/dist` as static files with a SPA fallback. _Done when:_ `pnpm --filter @afterparty/server dev` starts and `/api/health` answers.
- [x] **T1.2 Web skeleton** (M). `apps/web`: Vite + React + react-router. Routes `/` (enter code + name), `/play/:code`, `/host/:code`, `/studio`. Lazy-load the host route (it pulls in Phaser later) so the phone bundle stays small (budget: controller JS < 200 KB gzip). i18next set up with `en` **and `de`** locales (language auto-detected from the browser, switchable; the host language decides the language of round intros); **all user-facing strings go through `t()`** and every key must exist in both languages (add a test that compares the key sets). Dev proxy `/api` and the WebSocket to the server. *Done when:* `pnpm dev` runs both and the routes render placeholders.
- [x] **T1.3 Theme foundation** (M). `packages/theme`: tokens (colours, fonts, spacing, stroke) per [docs/art-direction.md](../docs/art-direction.md); React components `SketchBox`, `SketchButton`, `SketchCard`, `SketchProgress`, `AnswerShape` (circle, triangle, square, star); fonts loaded locally (no Google Fonts CDN, for privacy and offline use). Add fonts through the `add-asset` skill. _Done when:_ a `/dev/theme` route shows all components; they are readable at 1280×720.
- [x] **T1.4 Stick figures** (M). `packages/theme/src/stickman/`: procedural stick figure (skeleton of ~11 joints, poses as joint-angle tables, rough.js rendering, line boil at 8 fps, disabled under `prefers-reduced-motion`), and avatar = colour + accessory (from a list of ~12 simple accessories drawn as paths). Poses: idle, walk (2 frames), cheer, fall, think, write, point. _Done when:_ `/dev/theme` shows all poses; 50 animated figures stay at 60 fps on the host page in Chrome.
- [x] **T1.5 Room lifecycle** (L). `GameRoom` per architecture §3 and §4: create via `POST /api/sessions` (returns `code` + `hostSecret`), host joins with the secret, players join with name and a `playerToken` (localStorage), name filter (obscenity + max 16 characters + unique within the room), kick, reconnection (60 s), lock room, room disposes 30 min after the last activity. _Done when:_ @colyseus/testing tests cover join, duplicate names, kick, reconnect, wrong host secret.
- [x] **T1.6 Lobby UI** (M). Host: QR code (uqr → SVG) for `<joinBase>/play/<code>` plus the code in huge letters; joined players appear as stick figures walking in; player count; "Begin" button. Join base = `PUBLIC_URL` or an auto-detected LAN IPv4 (show a warning if only `localhost` is available). Controller: name entry → "You're in!" with your avatar; re-roll avatar button. _Done when:_ the playtest (T1.12) shows 3 phones joining.
- [x] **T1.7 Engine core** (L). `packages/engine`: phase machine, server clock and client clock sync, seeded RNG (mulberry32), scoring functions, answer log, fuzzy matcher, all **pure and unit-tested** (see architecture §5 to §7). _Done when:_ ≥ 90% line coverage on `packages/engine`.
- [x] **T1.8 Mode `pop-quiz`** (L). Follow [docs/game-modes.md#pop-quiz](../docs/game-modes.md#pop-quiz) and the `new-game-mode` skill. Item types: `mcq`, `truefalse`, `oddOneOut`. _Done when:_ the mode checklist in the skill is complete.
- [x] **T1.9 Round flow and scoreboard** (M). Round intro card (mode name, 1-line rules, 5 s), round results (top 5 + "your rank" on phones), final podium (stick figures cheering), "play again" back to lobby. _Done when:_ a full session with 2 rounds of pop-quiz runs end to end in the playtest.
- [x] **T1.10 Session Director v1** (M). Implement architecture §8 steps 1 to 6 (no live adaptation yet). Pure function plus tests with the example pack for 3, 12, 40 and 120 players and 6, 12 and 20 minutes. Until more modes exist, plans contain only `pop-quiz` rounds; the algorithm must already handle the full mode catalogue via metadata. _Done when:_ tests pass and the plans look sensible (print them in the test output).
- [x] **T1.11 Studio v1** (M). Pack list, pack view (items grouped by type with their slide thumbnail, evidence quote and explanation; disable or enable, edit text → `overrides.json`), session setup (Auto with duration; Guided form), plan preview with reasons, "Start session" → opens `/host/<code>` in a new tab. Studio API is restricted to localhost unless `STUDIO_PASSWORD` is set. _Done when:_ the presenter can disable an item, and it does not appear in the next session.
- [x] **T1.12 Bots and playtest harness** (M). `pnpm bots --code ABCD --count 20 [--accuracy 0.7] [--seed 1]`: headless Colyseus clients that join and answer with random delays (bot behaviour lives per mode, in `modes/<id>/src/bot.ts`). `pnpm playtest`: Playwright opens the host (1920×1080) and 3 phone contexts (390×844), plays a session with the example pack, saves screenshots per phase to `playtest-output/`, and fails on console errors. See the `playtest` skill. _Done when:_ `pnpm playtest` passes and the screenshots look right.
- [x] **T1.13 Basic report** (S). At session end the server writes `content/sessions/<yyyy-mm-dd>-<code>.json` (answer log, plan, per-item and per-concept accuracy, no IP addresses). The host shows a "Results for the presenter" page: accuracy per concept (bar list), the 5 hardest items, the most-chosen wrong answer per item. Export as Markdown and CSV. _Done when:_ the report renders for a playtest session.
- [x] **T1.15 Connection logs** (S, user request): join timeout + retry, "no state" rejoin, "Show logs" on every host/phone loading screen (D52).
- [x] **T1.16 Feedback and session report** (M, user request): phone feedback form on the final screen; host "Report & feedback" panel with correct rate and time-outs per round/question, feedback and logs, "Copy report + logs" (D51). Extends T1.13; T6.5 builds the full presenter report on it.
- [x] **T1.17 Timing and variety tuning** (S, user request): per-mode time factors and described time presets (D49), fewer multiple-choice rounds in Auto (D48), session slide filter (D50).
- [ ] **T1.14 Real-device test** (S, **human checkpoint**). The user runs a session with ≥ 5 real phones on a LAN (see architecture §10 for devcontainer networking). Record problems in §14.

**M1 Gate:** a full session (lobby → 2+ rounds → podium → report) works with real phones; 50 bots run without the server tick exceeding 50 ms (log the tick duration); reconnect after a 20 s phone lock works.

### M2: Skins on multiple choice (proves the content/skin split)

- [x] **T2.1 Phaser integration** (M). Host route mounts a Phaser 4 game in a React component for modes with `hostRenderer: 'phaser'`; scene ↔ React communication via a typed event bus; rough.js drawings rendered to textures once and cached. Lazy-loaded. _Done when:_ a test scene with 50 stick figures runs at 60 fps at 1920×1080.
- [x] **T2.2 Mode `fork-in-the-road`** (L), see game-modes.md. Includes the **risky shortcut** (difficulty-3 items) and **ghost** players (eliminated players keep answering and can revive).
- [x] **T2.3 Mode `boss-battle`** (L), see game-modes.md. Co-op; the boss is built from a slide crop (the "slide monster"); includes the QTE timing mini-game on phones (can be switched off for accessibility).
- [x] **T2.4 Director update**: the new modes are in the catalogue; finale preference for `boss-battle`. Tests updated.
- [x] **T2.5 Sound** (S): howler, Kenney CC0 sounds or our own recordings via `add-asset`; global mute on the host; no information relies on sound.

**M2 Gate:** a playtest with pop-quiz → fork-in-the-road → boss-battle passes; the user plays it once and gives feedback.

### M3: Slide modes (our main differentiator, so they come early)

- [x] **T3.1 Slide rendering helpers** (M): host component that shows a slide image with overlays positioned by normalised bboxes (mask a block, numbered slot, highlight, doodle circle); phone component that shows a crop or zoom of the slide (pinch zoom).
- [x] **T3.2 Mode `label-it`** (L).
- [x] **T3.3 Mode `put-in-order`** (M).
- [x] **T3.4 Mode `spot-the-mistake`** (L), including the decoy re-render technique (game-modes.md) so the altered block is not visually obvious.
- [x] **T3.5 Mode `piece-together`** (M), the co-op puzzle as a short breather.
- [x] **T3.6 Director update** + tests.

**M3 Gate:** each slide mode passes the playtest with the example pack **and** with the user's real deck from T0.7.

### M4: Player-written modes and moderation

- [x] **T4.1 Presenter remote** `/remote/:code` (M): pause, skip, next; moderation queue: hide any player-written entry before it is shown; kick player. Auth with `hostSecret` (from a QR code shown on the host's pause screen, visible only when the presenter presses `R`).
- [x] **T4.2 Text input pipeline** (S): length limits, obscenity filter (mask, do not block, so players are not stuck), rate limiting, deduplication.
- [x] **T4.3 Mode `fake-out`** (L). Logic, server, host, phone, bot, en+de, registry done (D55); moderation (T4.1) and teams (T4.6) wired.
- [x] **T4.4 Mode `confidently-wrong`** (L). Done like fake-out (entries editable until `vote`, seeds fill the ballot to 3, max 8 sampled, ties share the +200 bonus, votes logged with `correct: null`); moderation and teams wired.
- [x] **T4.5 Mode `dont-say-it`** (M).
- [x] **T4.6 Teams** (M): automatic team split (stick-figure colours) for modes whose `bestPlayers` maximum is exceeded; one submission per team (the first submission or a team vote; see game-modes.md).
- [x] **T4.7 Director update** + tests.
- [x] **T4.8 UI polish pass** (M, user request): a more professional look that is still a colourful game: consistent spacing scale, one header bar per screen (logo, room code, language, mute), cleaner Studio (cards, sections), coloured category accents per mode on intros, better final screen. Keep the scribble identity (art-direction.md); check 1280×720 and 360×640.

**M4 Gate:** the playtest passes with 3 and with 30 bots (teams kick in); moderation hides entries reliably.

### M5: Drawing and small modes

- [x] **T5.1 Mode `sketch-it`** (L): perfect-freehand canvas on phones, stroke streaming to the host only.
- [x] **T5.5 Draw your own avatar** (M, user request): in the lobby, players can draw their avatar (or face) with the sketch-it canvas while waiting; the drawing replaces the head/accessory of their stick figure everywhere (host and phone). Size and stroke limits; masked by the host's moderation (T4.1). Depends on T5.1.
- [x] **T5.2 Mode `match-up`** (M).
- [x] **T5.3 Mode `where-do-you-stand`** (S).
- [x] **T5.4 Director update** + tests.
- [x] **T5.6 Drawn avatars, round 2** (M, user feedback 2026-12-17): (a) drawing your character works only on phones; it must also work in a desktop/laptop browser (mouse, pen, trackpad; wide window); (b) players choose whether they draw **just the face** (replaces head + accessory, as now) or **the whole character** (the drawing replaces the stick figure everywhere, with a simple bob/tilt animation instead of poses). _Done when:_ both kinds can be drawn with mouse and touch, show on host and phone, and the remote can remove them.
- [x] **T5.7 Fix: sketch-it repeats words** (S, user bug report): a word that was already drawn reappears as an option in later turns/rounds. No item may be offered again after it was drawn in the same session; check dont-say-it for the same bug. _Done when:_ a test with a small item pool proves no repeats.

### M6: Session meta, power-ups, full report, live adaptation

- [x] **T6.1 Session map** (M): between rounds, a doodle map with one node per round, players' stick figures walk to the next node.
- [x] **T6.2 Coins and power-ups** (M): coins = round points / 100; a 20 s shop phase on phones; power-ups `fifty-fifty`, `shield` (keep streak on a miss), `double` (next correct ×2). At most one per round (D70).
- [x] **T6.3 `all-in` wager modifier** (S) for pop-quiz final rounds (D70).
- [x] **T6.4 Live adaptation** (M): architecture §8.7.
- [x] **T6.5 Full presenter report** (M): misconceptions detected (popular wrong answers, the best fooling lies from Fake Out), concept heatmap, suggested follow-up slides (the slides of weak concepts), export Markdown/CSV/JSON; Studio "Past sessions" list that opens a saved report (D73).
- [x] **T6.6 Skill `summarize-session`** (S): Claude Code reads a session JSON and writes a short presenter summary with follow-up suggestions (v2: in-app via the API). **Plus (user's original intent):** a second skill `session-feedback` that reads session JSONs (player feedback, connection logs, time-outs, warnings, the copied "report + logs" text) and turns them into improvements for the app itself: a triaged list (bug / UX / content / balance) appended to `plan/feedback-inbox.md` with evidence, and proposed tasks for milestones.md.
- [x] **T6.7 High Stakes bets** (M, user idea 2026-12-17): a poker-like point wager before player-vs-player rounds: open bet (fold / 10 % / 25 % / 50 % / all-in of your points, live pot on the host), then call or fold against the highest bet; after the round the pot goes to the best round score among the players still in, with poker side pots so nobody wins more from an opponent than they staked. Studio toggle. See D69.

### M7: Release preparation and v2

- [x] **T7.1 In-app generation (cloud BYOK or local)**: provider interface with three backends: cloud API (BYOK), bundled `llama-server`, Ollama (D53). Includes the agentic harness the generate-pack/review-pack skills describe (tools: read slide image, read blocks, write item, validate, self-review), so a local model follows the same steps as Claude Code. Original text: `packages/generator` per §8 v2; Studio upload flow; progress UI; the same validator plus an automatic second "review" call. **Part 1 done (2026-12-17, D79):** `packages/generator` (providers, harness, cache, `pnpm generate`), also the generator side of T7.12/T7.13. **Part 2 done (2026-12-17, D86):** Studio "New pack" card (upload PDF/PPTX → ingest job → slides, instructions, provider → generation job with progress, cancel, error view; Regenerate), `/api/generate/*` routes, one-job queue; the "built-in local model" option is a placeholder that T7.10 wires (`startServer({generation: {managed}})`).
- [x] **T7.2 PPTX input**: convert with LibreOffice headless (`soffice --convert-to pdf`) when available; also read speaker notes from the PPTX XML as extra context.
- [x] **T7.10 Local model manager** (M, user request): Studio page to download/select/delete local models (presets per D53 with size, RAM need, German rating, license), progress and checksum, hardware check (RAM/GPU), "test on my deck" button that generates 5 items and shows them. **Done (2026-12-17, D80):** `apps/server/src/local-ai/` + Studio page `/studio/local-ai`; "Local (managed)" provider wired. Open: Hub sha256/revisions pinned at first download (Hub unreachable during the build), German ratings after the benchmark.
- [x] **T7.11 Text-to-speech** (M, user request): read questions and round intros aloud on the host. Preinstalled robot voice (Web Speech + Web Audio effect) and downloadable Qwen3-TTS (D54); voice per language; mute/volume; never required to play (subtitles stay).
- [x] **T7.12 Presenter instructions for generation** (S, user request): free-text comments/prompts uploaded with the deck (e.g. "focus on slides 4–9", "audience: first-year students", "no questions about names") passed to the generator and stored in `pack.json` meta for regeneration.
- [x] **T7.13 Slide selection at generation** (S, user request): process only chosen slides (range field like the Studio session filter, D50) and mark other slides as context-only.
- [x] **T7.3 OCR fallback** for scanned decks (tesseract.js) to obtain text blocks.
- [ ] **T7.4 More themes** (not yet, user: later): chalkboard, blueprint, pixel (art-direction.md §5), plus (user request 2026-12-17) a **very modern sci-fi Tron / neon-pipes** theme, a **stylized acrylic hand-painted** theme and a **70s sci-fi** theme (old CRT TVs, pixelish, scanlines); theme switch in Studio.
- [x] **T7.14 External local engine** (S, user request 2026-12-17): besides the built-in model manager, point Afterparty at an engine that already has a model (Ollama, llama.cpp server, LM Studio, Janas, any OpenAI-compatible endpoint): base URL + model name, "test connection", no download. Selectable for generation and "test on my deck" (D77). D93.
- [x] **T7.15 Simple accounts + meta progression** (M, user request 2026-12-17): optional account = username + user-set password (hashed server-side, rate-limited login, no e-mail); XP, levels and unlocks (T7.8) follow the account across devices; guests keep the device profile and can attach it to an account. Export an account to a file and import it on another server. D91.
- [x] **T7.16 Live speed control** (S, user request 2026-12-17): the host (and presenter remote) can change the pace during a running game (e.g. 0.75x / 1x / 1.25x / 1.5x / 2x time multiplier); the running timer is rescaled, later phases use the new pace; shown on host and logged. D92.
- [x] **T7.17 One or two polished themes** (M, user request 2026-12-17): 1-2 carefully designed themes that do not look sloppy or AI-generated (consistent type scale, palette, shapes, motion), switchable in Studio, with the theme plumbing T7.4 reuses later. D89. Part 1 done (plumbing + Clean, D94); part 2 done (Neon + visual pass of all three themes, D94 h, D95).
- [x] **T7.18 Studio menus, Options and agent import** (L, user request 2026-12-17): the Studio was one long page of 8 cards and was confusing. It is now a hub with a central menu in three categories: **Create** (generate from a deck; import a pack made by another agent), **Play** (start a game; past sessions) and **Options** (AI models: local first, then online via API; read aloud; player accounts; characters). Options > AI models adds online providers (Anthropic, OpenAI, OpenRouter, Gemini, Mistral, Groq, any OpenAI-compatible URL + key, "Test connection") and a default for new packs. A button copies a self-contained agent prompt (built from the question guide and the pack format) and the deck bundle can be downloaded for Claude Code / Codex / opencode / any agent; the files it writes are imported, validated against the deck with the same code as `pnpm pack:validate`, and errors can be copied back to the agent. D98, D99, D100.
- [x] ~~T7.5 Second UI language~~ moved into M1: English **and German** from the start (D21, see T1.2).
- [x] **T7.6 Persistence**: decided: not needed yet, sessions stay JSON files (D84). SQLite (`node:sqlite`, built into Node 22) only if listing or querying becomes slow.
- [x] **T7.7 Docker image + deployment docs** (Caddy for HTTPS): `Dockerfile`, `docker-compose.yml`, `Caddyfile`(`.lan`), [docs/deploy.md](../docs/deploy.md).
- [x] **T7.8 Cross-session cosmetics**: device profile in localStorage (XP, unlocked accessories); no accounts.
- [~] **T7.9 Open-source release**: complete §11. Done: everything in [release-checklist.md](release-checklist.md) except the name/trademark check and the owner items listed there (copyright holder, contact address, repository URL, first-push secret re-scan).

### Future / maybe (unscheduled)

- [ ] **Team modes and team layer**: Three Ways (explain/draw/act), Huddle, Tug of War, Relay, Territory, Chain Reaction. See [docs/game-modes.md#future-ideas-maybe-not-scheduled](../docs/game-modes.md#future-ideas-maybe-not-scheduled). Decide after M4 (teams exist from T4.6).
- [ ] **Racetrack mode** (user idea): players customise a car at the start; answers drive the race. See game-modes.md future ideas.
- [ ] **Football / sports team mode** (user idea): a team match where answers pass, shoot and block. Needs teams (T4.6).

### Sprite studio (user request 2026-12-17)

- [x] **T8.1 Pixel sprite editor and sprite packs** (L, user request): draw your own character sprites instead of the generated stick figures. `packages/sprites` (format, pixel ops, PNG encoder), server store + routes (`content/sprites/<id>.json`, `GET` public / `PUT` Studio auth), editor at `/studio/sprites` (pencil, eraser, fill, picker, line, rectangle, mirror, onion skin, undo/redo, frames, autosave, live preview), "Characters" picker in the Studio setup, host and phones render every player with the pack (colour ring under the sprite; a drawn face/body keeps priority). D96, D97.
