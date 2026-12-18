# modes: game mode packages contract

One job per folder: `modes/<id>/` is one game mode (`@afterparty/mode-<id>`). Overview: [README.md](README.md). Rules per mode: [../docs/game-modes.md](../docs/game-modes.md).

## Inputs
- Playbook: [../.claude/skills/new-game-mode/SKILL.md](../.claude/skills/new-game-mode/SKILL.md)
- Reference: [../docs/architecture.md](../docs/architecture.md) §2, §6, §7
- Map cards: [../map/objects/modes/](../map/objects/modes/_index.md)
- Reference implementation: `pop-quiz/`

Every mode has the same shape: `src/meta.ts` (from the engine catalogue), `logic.ts` (+ `logic.test.ts` with a secret test), `server.ts`, `host.tsx`, `controller.tsx`, `bot.ts`, `i18n/{en,de}.json`. Phaser modes add `scene.ts`.

| Mode | Milestone | Status |
|---|---|---|
| pop-quiz | M1 | built |
| fork-in-the-road, boss-battle | M2 | built (Phaser host) |
| label-it, put-in-order, spot-the-mistake, piece-together | M3 | built |
| fake-out, confidently-wrong, dont-say-it, sketch-it, match-up, where-do-you-stand | M4–M5 | not started |

Do NOT load: other modes' files (except `pop-quiz` as the pattern).

## Check
`pnpm --filter @afterparty/mode-<id> test`, registry test, `pnpm check`, then a bot run with `pnpm bots:host --modes <id>`.
