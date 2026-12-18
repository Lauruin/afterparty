# Contributing to Afterparty

Thanks for helping. Please read the [Code of Conduct](CODE_OF_CONDUCT.md) first. Everything below also applies to AI coding agents; their entry point is [AGENTS.md](AGENTS.md).

## Set up

```bash
pnpm install        # Node 22+, pnpm (version pinned in package.json)
pnpm dev            # server on :2567, web on :5173
pnpm check          # lint + typecheck + unit tests: must pass before you open a pull request
pnpm playtest       # real browsers + bots on the example pack, screenshots in playtest-output/
```

`pnpm playtest` needs Chromium once: `pnpm exec playwright install chromium`.

## Rules in short

The binding list is [docs/agent-rules.md](docs/agent-rules.md). The ones that bite most often:

- Server is authoritative. Secrets (correct answers, other players' answers, drawing words) never go into synced state before their reveal; every mode has a test for it.
- Validate every message and HTTP body with Zod. Pack access only through `@afterparty/pack-schema`.
- Pure logic first, with Vitest tests next to the code (`foo.ts` + `foo.test.ts`).
- All user-facing text through i18next, **English and German**.
- Phone tap targets at least 48 px; check 1280x720 and 360x640.
- Dependencies: MIT, Apache-2.0, BSD, ISC or similar. **No GPL or AGPL.** New dependency: add a row to [plan/stack.md](plan/stack.md).
- Assets (fonts, images, sounds): CC0, CC-BY or OFL only, added by following [.claude/skills/add-asset/SKILL.md](.claude/skills/add-asset/SKILL.md) with a row in [assets/CREDITS.md](assets/CREDITS.md).
- Do not use other products' names in mode names or UI.

## Add a game mode

Follow the playbook [.claude/skills/new-game-mode/SKILL.md](.claude/skills/new-game-mode/SKILL.md) (readable by humans too). It points to the mode specs in [docs/game-modes.md](docs/game-modes.md), the mode interface in [docs/architecture.md](docs/architecture.md) and [modes/CONTEXT.md](modes/CONTEXT.md), and ends in a done checklist: server logic, host view, phone controller, bot, secrets test, en + de strings. Propose the idea first with the "New game mode" issue template.

## Other changes

- Before changing shared code, open [map/effects/CONTEXT.md](map/effects/CONTEXT.md) to see what the change hits and update the cards that become wrong.
- Decisions the docs do not settle go as a new row into [plan/decisions.md](plan/decisions.md).
- Translations: UI strings are in `apps/web/src/i18n/{en,de}.json`, mode strings in `modes/<id>/src/i18n/`. A locale test fails when a key exists in one language only.
- Quiz packs are content, not code: `content/packs/` is git-ignored. Only the self-made example under `content/examples/` is committed.

## Pull requests

Keep them small and focused, fill in the checklist of the template, and make sure `pnpm check` is green (CI runs it plus the build and the playtest). By contributing you agree that your work is licensed under the [Apache License 2.0](LICENSE).
