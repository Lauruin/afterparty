# Product overview

Architecture overview, repository layout, session setup modes and the AI content pipeline. Part of the plan ([CONTEXT.md](CONTEXT.md)); section numbers (§) are kept from the former single PLAN.md.

## 4. Architecture overview

```
  PDF ──► [ingest CLI] ──► ingest.json + slide images
                               │
                               ▼
          [generate-pack skill: Claude Code]  (v2: Claude API inside the app)
                               │
                               ▼
                 content/packs/<slug>/ pack.json + items/*.json
                               │
   ┌───────────────────────────┼──────────────────────────────┐
   │ apps/server (Node, Colyseus)                             │
   │  HTTP: /api/packs, /api/sessions, static slides & web    │
   │  GameRoom: lobby → Session Director plan → rounds        │
   │  modes/* server logic (via packages/registry)            │
   └──────────────▲───────────────────────▲───────────────────┘
       WebSocket  │                       │  WebSocket
   ┌──────────────┴─────────┐   ┌─────────┴─────────────┐
   │ apps/web /host/:code   │   │ apps/web /play/:code  │ × N phones
   │ React + Phaser scenes  │   │ React (DOM only)      │
   └────────────────────────┘   └───────────────────────┘
```

Full detail: [docs/architecture.md](../docs/architecture.md).

## 6. Repository layout

```
/                       pnpm workspace root
├─ AGENTS.md            agent entry (CLAUDE.md points to it)
├─ PLAN.md              router into plan/
├─ plan/                the plan: milestones, decisions, progress log
├─ map/                 system map of the code (objects, processes, effects)
├─ docs/                specs + agent-rules.md
├─ .claude/skills/      dev skills: generate-pack, review-pack, new-game-mode, playtest, add-asset, next-task
├─ apps/
│  ├─ server/           Colyseus + HTTP server (serves the web build in production)
│  ├─ web/              one Vite app, routes: /  /play/:code  /host/:code  /remote/:code  /studio
│  └─ bots/             headless bot players and host (pnpm bots, pnpm bots:host)
├─ packages/
│  ├─ pack-schema/      Zod schemas + types + loader + validator for packs (single source of truth)
│  ├─ ingest/           PDF → ingest.json + images (CLI)
│  ├─ engine/           pure game logic: phases, scoring, fuzzy matching, Session Director, RNG
│  ├─ registry/         lists all modes; exports server and web halves separately
│  ├─ theme/            design tokens, sketch components (rough.js), stick figures, fonts, sounds
│  └─ generator/        (M7) Claude API pack generation, shares prompts with the skills
├─ modes/<mode-id>/     one package per game mode, subpath exports ./server ./host ./controller ./meta
├─ content/
│  ├─ inbox/            drop PDFs here (gitignored)
│  ├─ packs/<slug>/     generated packs (gitignored)
│  ├─ examples/         our own example deck + pack, committed, used in tests
│  └─ sessions/         session results JSON (gitignored)
└─ assets/
   ├─ CREDITS.md        every third-party asset with source, author, license
   └─ third-party/      downloaded assets with their LICENSE files
```

Package names: `@afterparty/<dir-name>`, modes are `@afterparty/mode-<id>`.

## 7. Session setup: Auto, Guided, Manual

The presenter chooses in Studio. **Auto is preselected.**

| Setup                      | Presenter does                                                                                                             | What happens                                                                                                                                    |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| **Auto** (default)         | Clicks "Start" (optionally sets duration, default 12 min)                                                                  | Session Director builds the plan from the pack, the AI's `directorHints` and the actual player count when the host presses "Begin" in the lobby |
| **Guided**                 | Fills a short form: duration, vibe (`chill` / `competitive` / `creative`), focus concepts, modes on/off, teams on/off      | Director runs with these constraints                                                                                                            |
| **Manual**                 | Builds the round list: pick modes, order, items                                                                            | Director only validates (player limits, item counts)                                                                                            |
| **Free-text instructions** | Writes e.g. "focus on chapter 3, no drawing, audience are first-year students" into `content/packs/<slug>/instructions.md` | **v1:** applied at generation time by the `generate-pack` skill (re-run it). **v2 (M7):** sent to the API.                                      |

Plan preview: Studio always shows the plan with one `reason` per round ("Opener: easy warm-up on the 3 core concepts"). The presenter can swap a round with one click (re-roll) or skip it live from the host screen.

Algorithm: [docs/architecture.md §8](../docs/architecture.md#8-session-director-auto-mode).

## 8. AI content pipeline

### v1 (M0 to M6): Claude Code is the generator

1. The presenter drops `talk.pdf` into `content/inbox/`. Optional: `instructions.md` with free-text wishes.
2. `pnpm ingest content/inbox/talk.pdf` → `content/packs/talk/ingest.json` + `slides/*.png` (deterministic, no AI).
3. Run the skill **`generate-pack`** in Claude Code. The agent looks at every slide image, reads `ingest.json`, writes `pack.json` + `items/*.json` following [docs/question-writing-guide.md](../docs/question-writing-guide.md).
4. `pnpm pack:validate talk` checks schema, references, verbatim evidence quotes, length limits and answer-position balance.
5. Skill **`review-pack`** runs in a fresh subagent (an independent read) and writes `review.md`. The generator fixes the issues.
6. The presenter reviews in Studio (disable or edit items). Edits go to `overrides.json`; AI output stays untouched, so regeneration does not lose edits.

### v2 (M7): in-app generation

- Same schema (Zod → JSON Schema via `z.toJSONSchema`) used as **structured output**. Same rules (the question-writing guide becomes the system prompt).
- Model: `claude-sonnet-5-5` (configurable). PDF sent as a document block plus `ingest.json` text blocks. Stream long requests.
- Key handling: the user brings their own Anthropic API key. It is sent per request to our server over HTTPS, used once, never logged or stored server-side. Optional "remember on this device" keeps it in browser localStorage only.
- "Sign in with Claude": only if Anthropic offers an official OAuth flow for third-party apps at that time. Do not build on unofficial methods.
- Rough cost: a 40-slide deck is ~100k input tokens and ~20k output tokens, about $0.40 at Sonnet 5.5 prices ($2 / $10 per million tokens). Cache packs by `pdfSha256`.
- Before implementing, read the Claude API docs (or the `claude-api` skill) for current request shapes, refusal handling and fallbacks. Do not write API code from memory.
