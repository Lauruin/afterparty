# Architecture

This document is the technical spec for the runtime. When code and this document disagree, fix one of them in the same change and log it in PLAN.md §12.

## 1. Components

| Component   | Package                | Responsibility                                                                                                    |
| ----------- | ---------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Server      | `apps/server`          | HTTP API, static files, Colyseus `GameRoom`, loading packs, writing session results                               |
| Engine      | `packages/engine`      | Pure logic: phase machine, scoring, clock helpers, RNG, fuzzy matching, text filter, Session Director             |
| Pack schema | `packages/pack-schema` | Types, Zod schemas, loader, validator                                                                             |
| Registry    | `packages/registry`    | `serverModes` (imports `modes/*/server`) and `webModes` (imports `modes/*/host` and `modes/*/controller`, lazily) |
| Modes       | `modes/<id>`           | One mode each: `meta`, server logic, host view, controller view, bot behaviour                                    |
| Theme       | `packages/theme`       | Design tokens, sketch components, stick figures, fonts, sounds                                                    |
| Web         | `apps/web`             | Routes `/`, `/play/:code`, `/host/:code`, `/remote/:code`, `/studio`, `/dev/*`                                    |

Dependency direction (no cycles): `pack-schema` ← `engine` ← `modes/*` ← `registry` ← `apps/*`. `theme` is used by `modes/*` (UI parts) and `apps/web`.

## 2. Mode package shape

```
modes/pop-quiz/
  package.json        name @afterparty/mode-pop-quiz, exports: "./meta", "./server", "./host", "./controller", "./bot"
  src/meta.ts         ModeMeta (no imports from React or Phaser!)
  src/logic.ts        pure functions: createState, reducers, scoring → unit tests in logic.test.ts
  src/server.ts       ModeServer implementation wiring logic.ts to the runtime
  src/host.tsx        host view (React, optionally mounts a Phaser scene)
  src/controller.tsx  phone view (React only, keep it small)
  src/bot.ts          bot behaviour for load tests and playtests
  src/i18n/en.json    strings for this mode
```

The server must never import `host.tsx` or `controller.tsx`; the web app must never import `server.ts`. The `exports` map enforces this.

## 3. Room lifecycle

```
POST /api/sessions {packSlug, setup}  ──►  server creates GameRoom
     ◄── {code, hostSecret, joinUrl}
Host opens /host/<code>, joins with {role:'host', hostSecret}
Players open /play/<code>, join with {role:'player', name, playerToken}

phase: lobby ──(host: begin)──► planning ──► round-intro ──► round (mode phases...) ──► round-results
          ▲                                     ▲                                          │
          │                                     └──────────── next round ──────────────────┤
          └────────── host: play again ◄──── ended ◄──── final ◄───── (no rounds left) ────┘
                                     (M6: `map` and `shop` phases between round-results and round-intro; `bets` between round-intro and round)
```

- **Room code:** 4 letters from `BCDFGHJKLMNPQRSTVWXZ` (consonants only, so no real words appear). Set it as the Colyseus `roomId` in `onCreate` (check in the Colyseus 0.18 docs that custom room IDs are supported; if not, use `filterBy(['code'])` and look up by code). Reject codes that collide with an existing room.
- **Host secret:** 32 random bytes, base64url. Required for every `host:*` message and for `/remote`.
- **Player identity:** `playerToken` (random UUID in localStorage per room code). A rejoin with the same token restores the same player (name, score, avatar).
- **Optional account (T7.15, D91):** a player may add `accountToken` (login token, 43 chars) to the join options. The server links the seat to that account (server-only; an unknown or expired token joins as a guest), shows the level in `PlayerState.level`, limits looks to the account's unlocks and awards XP to the account when the phase becomes `final`. A lobby rejoin may change the link; later rejoins keep it.
- **Reconnection:** on unexpected leave, `allowReconnection(client, 60)`. The client stores Colyseus' reconnection token in sessionStorage and retries with backoff (0.5 s, 1 s, 2 s, 4 s, then every 5 s) and on `visibilitychange` to visible.
- **Limits:** `maxClients` 151 (150 players + host). Player names: 1 to 16 characters after trimming, obscenity-masked, unique (append " 2" on collision).
- **Disposal:** 30 min after the last message, or 10 min after `ended`.
- **Locking:** the host can lock the room (no new players) and unlock it.

## 4. Synced state (Colyseus Schema)

```ts
class PlayerState extends Schema {
  @type('string') id: string // stable player id (not the token!)
  @type('string') name: string
  @type('string') avatar: string // JSON: {color, accessory}
  @type('number') score: number
  @type('boolean') connected: boolean
  @type('string') team: string // '' when no teams
  @type('number') level: number // account level badge (T7.15); 0 = guest
}

class GameState extends Schema {
  @type('string') code: string
  @type('string') packSlug: string // for slide image URLs (public anyway)
  @type('string') phase: string // lobby | planning | round-intro | round | round-results | map | shop | bets | final | ended
  @type('boolean') locked: boolean
  @type('boolean') paused: boolean
  @type('number') pace: number // live pace (T7.16, D92), 1 = normal
  @type('number') roundIndex: number
  @type('number') roundCount: number
  @type('string') modeId: string
  @type('string') modePhase: string // phase id inside the mode, e.g. 'question'
  @type('number') phaseEndsAt: number // server epoch ms; 0 = no timer
  @type('string') modeView: string // JSON from mode.publicView(); NO secrets before reveal
  @type('string') planView: string // JSON: [{modeId, title}] for the map
  @type({ map: PlayerState }) players = new MapSchema<PlayerState>()
}
```

Verify the decorator syntax and `MapSchema` usage against `@colyseus/schema` 5.x type definitions before writing code.

## 5. Messages

All payloads are validated with Zod on the server. Invalid messages are dropped and logged at debug level. Each client is rate-limited to **20 messages/s** (token bucket), except `mode:stroke`, which allows 30/s.

**Client → server**

| Type                         | From                          | Payload                         | Effect                                                                |
| ---------------------------- | ----------------------------- | ------------------------------- | --------------------------------------------------------------------- |
| `ping`                       | any                           | `{t: number}`                   | answers `pong`                                                        |
| `mode`                       | player                        | `{type: string, data: unknown}` | forwarded to `mode.onMessage`                                         |
| `avatar:reroll`              | player (lobby only)           | `{}`                            | new random avatar                                                     |
| `avatar:set`                 | player (lobby only)           | `{color, accessory}`            | chosen look from the device wardrobe (T7.8, D82; values must be known) |
| `avatar:stroke`              | player (lobby only)           | `{id, c, w, p: number[]}`       | a chunk of the drawn avatar (T5.5), like sketch-it strokes            |
| `avatar:undo` / `avatar:clear` | player (lobby only)         | `{}`                            | edits the drawing in progress                                         |
| `avatar:save`                | player (lobby only)           | `{kind: 'face' \| 'body'}`      | saves the drawing as face or whole character (D67)                    |
| `avatar:remove`              | player (lobby only)           | `{}`                            | back to the stick figure                                              |
| `shop:buy`                   | player (shop phase)           | `{powerUp: id \| null}`         | buys one power-up for the next round, or skips (T6.2)                 |
| `bets:act`                   | player (bets phase)           | `{choice: 'fold' \| 'call' \| 10 \| 25 \| 50 \| 100}` | open step: a tier or fold; call step: call or fold (T6.7) |
| `feedback`                   | player (final screen)         | `{text, rating?}`               | stored in the session report (D51)                                    |
| `host:begin`                 | host                          | `{}`                            | lobby → planning → first round                                        |
| `host:next`                  | host/remote                   | `{}`                            | ends the current step now (round-intro, bets, round phase, round-results, map, shop; D78) |
| `host:skipRound`             | host/remote                   | `{}`                            | round: jumps to round-results; intro/bets: drops the round (no stakes taken, power-ups refunded); results/map/shop: like next |
| `host:pause` / `host:resume` | host/remote                   | `{}`                            | freezes timers (stores the remaining ms)                              |
| `host:pace`                  | host/remote                   | `{pace: 0.75 \| 1 \| 1.25 \| 1.5 \| 2}` | live speed control (T7.16, D92): `state.pace`; the running timer is rescaled (never below 1 s), later phases use it; one bucket per room (5, then 2/s); ignored on the final screen |
| `host:kick`                  | host/remote                   | `{playerId}`                    | removes the player, blocks the token                                  |
| `host:lock`                  | host/remote                   | `{locked: boolean}`             |                                                                       |
| `host:hide`                  | host/remote                   | `{entryId}`                     | moderation: removes a player-written entry                            |
| `host:voidItem`              | host/remote                   | `{itemId}`                      | removes points awarded for that item and marks it `voided` in the log |
| `host:rerollRound`           | host (Studio preview / lobby) | `{roundIndex}`                  | director picks an alternative                                         |
| `host:playAgain`             | host                          | `{}`                            | final/ended → lobby, scores reset                                     |
| `host:removeFace`            | host/remote                   | `{playerId}`                    | moderation: removes a player's drawn avatar                           |
| `host:buzz`                  | host/remote                   | `{}`                            | dont-say-it taboo buzz                                                |
| `host:moderation`            | host/remote                   | `{}`                            | resends the moderation queue                                          |
| `host:report`                | host                          | `{}`                            | resends the end-of-session report                                     |

**Server → client**

| Type      | To            | Payload                                                                                 |
| --------- | ------------- | --------------------------------------------------------------------------------------- |
| `pong`    | sender        | `{t, serverNow}`                                                                        |
| `private` | one player    | `{modeId, modePhase, data}` from `mode.privateView`                                     |
| `host`    | host + remote | `{type, data}` mode data only the host may see (e.g. drawing strokes, moderation queue) |
| `toast`   | one or all    | `{key, params}` i18n key                                                                |
| `kicked`  | one player    | `{}`                                                                                    |
| `welcome` | one player    | `{playerId}` after every join/rejoin/reconnect, so the phone knows which player it is   |

## 6. Mode interface

```ts
type ItemType = Item['type'] // from @afterparty/pack-schema

interface ModeMeta {
  id: string // kebab-case, equals the folder name
  titleKey: string // i18n key
  rulesKey: string // 1-line rules for the round intro
  itemTypes: ItemType[]
  minPlayers: number // hard minimum (director never picks below)
  maxPlayers: number // hard maximum without teams
  bestPlayers: [number, number] // sweet spot
  teamsAbove?: number // switch to teams above this count (undefined = never)
  minItems: number
  maxItems: number
  secondsPerItem: number // average, for time budgeting
  overheadSeconds: number // intro + final reveal
  category: 'speed' | 'slide' | 'creative' | 'social' | 'coop' | 'breather'
  energy: 1 | 2 | 3 // 1 calm, 3 hectic
  hostRenderer: 'dom' | 'phaser'
  milestone: 'M1' | 'M2' | 'M3' | 'M4' | 'M5' | 'M6'
}

interface RoundContext {
  roundIndex: number
  items: Item[] // already chosen by the director, in play order
  players: ReadonlyArray<{ id: string; name: string; team: string; connected: boolean }>
  pack: PackRuntime // slides, blocks, concepts
  rng: Rng // seeded, deterministic
  settings: SessionSettings // e.g. qteEnabled, timeScale = live pace × mode timeFactor (read it when a phase starts, D92; the Studio `theme` setting is synced in GameState.theme, not passed to modes)
  now(): number // server ms
  sendPrivate(playerId: string, data: unknown): void
  sendHost(type: string, data: unknown): void
  award(e: ScoreEvent): void // the engine applies it, logs it and updates PlayerState.score
  log(e: AnswerLogEntry): void // for the report
}

interface PhaseDef<S> {
  id: string // e.g. 'question', 'answer', 'reveal'
  durationMs(ctx: RoundContext, s: S): number | null // null = waits for host:next
  canEndEarly?(ctx: RoundContext, s: S): boolean // e.g. all connected players answered
  onEnter?(ctx: RoundContext, s: S): void
  onExit?(ctx: RoundContext, s: S): void
}

// Implemented in packages/engine/src/mode.ts. onMessage also receives the current phase id;
// a phase whose durationMs is 0 is skipped without being published (D33).
interface ModeServer<S> {
  meta: ModeMeta
  createState(ctx: RoundContext): S
  phases(ctx: RoundContext, s: S): PhaseDef<S>[] // phase list for the round; may repeat per item
  onMessage(ctx: RoundContext, s: S, playerId: string, type: string, data: unknown): void
  publicView(ctx: RoundContext, s: S, phaseId: string): unknown // → state.modeView
  privateView?(ctx: RoundContext, s: S, phaseId: string, playerId: string): unknown
  onPlayerJoin?(ctx: RoundContext, s: S, playerId: string): void // late joiners
}
```

The engine's runtime (in `apps/server`) loops: enter phase → set `phaseEndsAt` → on timer, `host:next` or `canEndEarly` → exit → next phase. After every message it recomputes `publicView` and the `privateView`s and sends only what changed (compare JSON strings).

**Secret rule:** `publicView` must not contain the correct answer, other players' answers, drawing words or authorship of entries until the phase where they are revealed. Each mode has a test that walks through all phases with a fixture and asserts this.

## 7. Time, scoring, matching

### 7.1 Clock sync

On connect the client sends 5 `ping`s 200 ms apart, then one every 30 s. For each `pong`: `rtt = now - t`, `offset = serverNow - (t + rtt / 2)`. Use the offset from the sample with the lowest RTT. The countdown shows `phaseEndsAt - (Date.now() + offset)`.

### 7.2 Answer timing

`elapsed = receivedAt - questionShownAt - min(rtt/2, 300)` (server side; `rtt` from the player's last pings). Clamp to `[0, limit]`.

### 7.3 Scoring (in `packages/engine/src/scoring.ts`)

- Correct answer: `points = round10(500 + 500 * (1 - elapsed / limit))`, so 500 to 1000.
- Streak bonus: `+50 * min(streak - 1, 5)` for the 2nd to 6th consecutive correct answer (max +250).
- Risky (difficulty 3 via a risk choice): ×1.5. Wager (M6): see game-modes.md `all-in`.
- Partial credit modes (ordering, labelling, matching): `points = round10(1000 * fractionCorrect)`, plus a speed bonus of up to 200 only when everything is correct.
- Votes (player-written modes): fixed points per vote (game-modes.md).
- Wrong or no answer: 0, the streak resets (unless `shield`).

### 7.4 Fuzzy matching (in `packages/engine/src/match.ts`)

`normalize(s)`: lowercase (locale-aware), NFKD, strip diacritics, `ß→ss`, `æ→ae`, `ø→o`, remove punctuation, collapse whitespace, drop leading articles (`the a an der die das ein eine le la les el los un une`).
`isMatch(guess, answers[])`: normalised exact match, **or** Levenshtein distance ≤ `floor(len/6)` when `len >= 5`, **or** the guess equals an answer without spaces. `isClose(...)`: distance ≤ `floor(len/3)`, which shows a private "close!" hint.

### 7.5 Seeded RNG

`mulberry32(seed)`; session seed = random at creation, stored in the session result so plans can be reproduced.

## 8. Session Director (Auto mode)

Pure function in `packages/engine/src/director/`:

```ts
plan(input: {
  pack: PackRuntime
  modes: ModeMeta[]
  playerCount: number
  setup: { kind: 'auto' | 'guided' | 'manual'
           durationMin?: number                    // default 12
           vibe?: 'chill' | 'competitive' | 'creative'
           focusConceptIds?: string[]
           disabledModes?: string[]
           teams?: 'auto' | 'on' | 'off'
           manualRounds?: { modeId: string; itemIds?: string[] }[] }
  seed: number
}): { rounds: PlannedRound[]; warnings: string[] }

type PlannedRound = { modeId: string; itemIds: string[]; estimatedSeconds: number; reason: { key: string; params: Record<string, string | number> }; teams: boolean; slot: string }
```

### 8.1 Step 1: eligible modes

Keep a mode if: not disabled; `playerCount >= minPlayers`; `playerCount <= maxPlayers` **or** `teamsAbove` is defined (then `teams = true`); the pack has `>= minItems` active items of its `itemTypes`; its milestone is implemented (registry). Respect `directorHints.avoidModes`.

### 8.2 Step 2: time budget

`budgetSec = durationMin * 60 - 60` (lobby/final overhead). A round's cost is `overheadSeconds + n * secondsPerItem`.

### 8.3 Step 3: arc template

Pick a template by duration and fill the slots with eligible modes:

| Duration                 | Slots                                                                                  |
| ------------------------ | -------------------------------------------------------------------------------------- |
| ≤ 8 min                  | `opener` · `main` · `finale`                                                           |
| 9 to 15 min (default 12) | `opener` · `slide` · `social/creative` · `speed` · `finale`                            |
| 16 to 25 min             | `opener` · `slide` · `social` · `speed` · `breather` · `creative` · `slide` · `finale` |
| > 25 min                 | the 16-to-25 template plus repeats of `main`, ending with `finale`                     |

Slot → preferred modes (first eligible wins; ties broken by `directorHints.suggestedArc` order, then by RNG):

- `opener`: `pop-quiz` (difficulty 1 to 2, 4 to 5 items)
- `slide`: `label-it`, `spot-the-mistake`, `put-in-order`
- `social`: `fake-out`, `confidently-wrong`, `dont-say-it`
- `creative`: `sketch-it`, `dont-say-it`, `confidently-wrong`
- `speed`: `fork-in-the-road`, `match-up`, `pop-quiz`
- `breather`: `piece-together`, `where-do-you-stand`
- `main`: any not used yet, preferring categories not used yet
- `finale`: `boss-battle`, else `fork-in-the-road`, else `pop-quiz` (hardest items)

Vibe adjustments: `chill` swaps `speed` for `breather` and limits energy to ≤ 2 outside the finale; `competitive` replaces `creative` with `speed`; `creative` replaces `speed` with `creative`.
Hard rules: never the same mode twice in a row; at most 2 rounds of one mode (except pop-quiz: 3); if a slot has no eligible mode, drop it and add the time to the other rounds.

### 8.4 Step 4: item allocation

1. Reserve for the finale: the 3 to 6 hardest unused items it can consume.
2. For each other round in order: choose `n` items, where `n` is the largest number with `minItems ≤ n ≤ maxItems` that fits the remaining time share (time share = budget × the slot's weight; opener 0.15, finale 0.25, rest split equally).
3. Choose items by **concept coverage**: weight = `importance` (×2 for focus concepts); pick the item whose concepts have the lowest "times covered so far / weight" ratio; break ties by difficulty fit (opener: easy; later rounds: medium; finale: hard) and then by RNG.
4. Order items within a round from easy to hard.
5. Never reuse an item in one session.

### 8.5 Step 5: reasons

Template strings with parameters, e.g. `"Opener: {n} easy questions on {conceptNames}"`, `"Slide round on '{slideTitle}'"`. These are i18n keys.

### 8.6 Step 6: replanning

The plan is computed at `host:begin` with the actual player count. Studio shows a preview with the expected player count (default 20). If players join during the game, nothing changes; modes handle late joiners.

### 8.7 Step 7: live adaptation (M6)

After each round: per-concept accuracy over that round's items. If a concept with `importance >= 2` has accuracy < 50%: (a) show its `explanation` + slide on the round results screen ("Quick recap"), and (b) in the next round that can consume a fitting item of that concept, swap one planned item for it.

### 8.8 Manual mode

`manualRounds` are taken as they are; missing `itemIds` are filled by step 4; violations of hard limits become `warnings` (shown in Studio), not silent changes.

## 9. HTTP API

| Method & path                      | Auth        | Purpose                                                           |
| ---------------------------------- | ----------- | ----------------------------------------------------------------- |
| `GET /api/health`                  | none        | `{ok, version}`                                                   |
| `GET /api/packs`                   | studio      | list `{slug, title, language, itemCounts, updatedAt}`             |
| `GET /api/packs/:slug`             | studio      | merged pack incl. disabled items, for Studio                      |
| `PATCH /api/packs/:slug/items/:id` | studio      | `{status?: 'active'                                               | 'disabled', patch?: Partial<Item>}`→`overrides.json` |
| `POST /api/plan/preview`           | studio      | director preview for given setup + expected players               |
| `POST /api/sessions`               | studio      | `{packSlug, setup}` → `{code, hostSecret, joinUrl}`               |
| `GET /api/sessions/:code/report`   | host secret | report JSON (also after the room ended, from `content/sessions/`) |
| `GET /api/generate`                | studio      | generation jobs (polled), `managed.available`, saved `engines` (no keys), `maxUploadBytes` (T7.1, D86, D93) |
| `GET /api/generate/decks`          | studio      | uploaded decks without `pack.json` yet                            |
| `POST /api/generate/upload?name=&slug=` | studio, rate-limited | raw PDF/PPTX body (≤ 100 MB, magic bytes) → ingest job |
| `POST /api/generate/jobs`          | studio, rate-limited | `{slug, instructions?, slides?, provider}` → generation job; the BYOK key is held in memory for this job only |
| `POST /api/generate/jobs/:id/cancel` | studio, rate-limited | cancel a queued or running job                                |
| `GET /api/import/decks`            | studio      | every folder with a valid `ingest.json` (drafts and packs): `{slug, sourceFile, pageCount, hasPack}`, ≤ 200 |
| `GET /api/import/prompt?slug=`     | studio      | `{prompt, guideVersion}`: self-contained prompt for another agent (Claude Code, Codex, opencode…), built from the guide + pack format; deck block when `slug` has an `ingest.json` |
| `GET /api/import/bundle/:slug`     | studio      | zip download `afterparty-deck-<slug>.zip`: `<slug>/ingest.json`, `<slug>/slides/NNN.png` (paths checked inside `slides/`), `<slug>/README.txt`; streamed, ≤ 200 MB of slides |
| `POST /api/import?slug=&commit=0\|1&replace=0\|1` | studio, rate-limited | pack files from another agent as JSON `{files: [{name, text}]}` or a zip → staged, normalised, checked with `validatePack` → `{ok, committed, errors, warnings, stats, accepted, ignored}`; `commit=1` writes only when valid (pack-format §8) |
| `GET /api/local-ai`                | studio      | local model manager status: presets, download task, llama-server, active model, "test on my deck" (T7.10, D80; polled) |
| `GET /api/local-ai/hardware`       | studio      | RAM, CPU, disk, GPU hints, recommended preset and llama-server build |
| `GET /api/local-ai/ollama`         | studio      | vision models of a running Ollama (or `reachable: false`)         |
| `POST /api/local-ai/models/:presetId/download` · `/delete` | studio, rate-limited | download (resume) or delete a preset; ids only, never URLs/paths |
| `POST /api/local-ai/active`        | studio, rate-limited | `{presetId \| null}` the model "Local (managed)" uses     |
| `POST /api/local-ai/runtime/download` | studio, rate-limited | `{variant: cpu\|vulkan\|metal}` llama-server from the pinned llama.cpp release |
| `POST /api/local-ai/download/cancel` · `/runtime/start` · `/runtime/stop` | studio, rate-limited | pause a download; start/stop the llama-server child process |
| `POST /api/local-ai/test` · `/test/cancel` | studio, rate-limited | `{slug, engineId?}`: 5 sample items from an existing pack with the active model or a saved engine (nothing written) |
| `GET /api/engines` | studio | saved external engines (T7.14, D93): `{id, name, kind, baseUrl, model, hasKey}`, never a key |
| `POST /api/engines` · `/api/engines/:id/delete` | studio, rate-limited | save (add or update by `id`; `apiKey` absent keeps, `""` removes) or remove an engine; stored in `<content>/engines.json` (mode 0600) |
| `POST /api/engines/test` | studio, rate-limited | `{kind, baseUrl, model?, apiKey?, engineId?}`: lists models, one text and one image request (does the model see images?) |
| `POST /api/account/register` · `/login` | none, rate-limited (address + username) | `{username, password, device?}` → `{token, account}`; login errors do not tell whether the name exists (T7.15, D91) |
| `GET` · `DELETE /api/account`, `POST /api/account/password` · `/logout`, `GET /api/account/export` | Bearer login token | own account view; delete and password change need the password; export = file with username, scrypt hash + params, progress |
| `POST /api/account/import`        | none, rate-limited | `{file, password, username?}` (≤ 16 kB): verifies the password against the file's hash, refuses a taken name (409) |
| `GET /api/accounts` · `DELETE /api/accounts/:id` | studio | account count + list, delete (moderation) |
| `GET /packs/:slug/slides/:file`    | none        | slide images (`.webp` for phones, `.png` for the host)            |
| `GET /*`                           | none        | web app (production)                                              |

**Studio auth:** allowed when the request comes from `127.0.0.1`/`::1`, or with HTTP Basic auth matching `STUDIO_PASSWORD`. Without a password, requests from other hosts get 403. Slide images are public by necessity (phones need them); this is listed in docs/risks.md.

## 10. Deployment topologies and networking

| Setup                                       | How                                                                               | Notes                                                                                                                                                                                                                                                                                     |
| ------------------------------------------- | --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A. Presenter laptop on LAN** (v1 default) | `pnpm build && pnpm start` on the laptop; phones open the LAN IP shown in the QR  | Guest Wi-Fi often isolates clients from each other → use a phone hotspot or setup B                                                                                                                                                                                                       |
| **B. Hosted server**                        | Docker image (M7) behind Caddy with HTTPS                                         | Most reliable for events; enables the Wake Lock API (needs HTTPS)                                                                                                                                                                                                                         |
| **C. Development in the devcontainer**      | `pnpm dev` binds `0.0.0.0`; VS Code forwards ports to the host's `localhost` only | Real phones cannot reach the container directly. For phone tests: run `pnpm build && pnpm start` on the host machine (outside the container), or forward with a tunnel (needs allowlisting in `.devcontainer/extra-hosts.txt`). Day-to-day: Playwright phone emulation (`pnpm playtest`). |

`joinUrl` = `PUBLIC_URL` if set, else `http://<first non-internal IPv4>:<PORT>`. The lobby shows a warning if only loopback is available.

## 11. Persistence

v1 uses files only:

- packs: `content/packs/<slug>/` (read on session creation; cached in memory with mtime check)
- player accounts (T7.15): `content/accounts.json` (mode 0600), loaded at start, written atomically after every change; usernames, scrypt hashes, XP, look, SHA-256 hashes of login tokens
- session results: `content/sessions/<yyyy-mm-dd>-<code>.json` at session end: `{code, packSlug, seed, plan, players: [{id, name, finalScore}], log: AnswerLogEntry[], startedAt, endedAt}`. No IP addresses or tokens. A Studio setting `storeResults: false` disables writing.

## 12. Security checklist (every PR touching the server)

- Zod validation on every message and every HTTP body.
- Rate limits (§5), size limits (names 16, text entries 120, guesses 40, stroke batch ≤ 200 points).
- Host-only messages check the host secret / role.
- No secrets in `modeView` before reveal (test per mode).
- Studio endpoints restricted (§9).
- Pack import (`/api/import`, pack-format §8): JSON body ≤ 6 MB (≤ 60 files, ≤ 3 MB each) or zip ≤ 12 MB with ≤ 80 entries and ≤ 24 MB unpacked (checked from the zip directory before inflating; zlib inflates each entry with its declared size as a hard cap, so a lying header or a single-block deflate bomb costs nothing); before validating, an import is refused above 2000 items, 5000 evidence entries or a near-duplicate check budget of 1.5·10⁸ character comparisons (about 4 s; long unbounded prompts would block the event loop for minutes); JSON nesting ≤ 16 levels, ≤ 100 000 values per file, no `__proto__`/`constructor`/`prototype` keys; file names are only classified, never used as paths; staging in `<packs>/.import-*` is always removed; one import per pack at a time; never writes through a symlinked pack folder; nothing from imported files is logged.
- Never log player text content at info level.
