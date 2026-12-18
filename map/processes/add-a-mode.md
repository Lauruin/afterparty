---
type: process
status: verified
verified: 2026-12-16 (working tree)
consumes: [../objects/modes/mode-server.md, ../objects/web/theme.md]
produces: [../objects/modes/mode-package.md]
description: a new game mode from spec to playable
---

# add-a-mode

A mode spec in docs/game-modes.md becomes a registered, tested, playable package.

## Input → Movement → Output

The mode's section in `docs/game-modes.md`. Copy the `pop-quiz` package shape, write pure logic with tests, wire server/host/controller/bot, register it. Output: the director can plan it and Studio lists it.

## Why this shape

Registering in one place (registry + catalogue flag) is what makes a mode exist; skipping it leaves a package nobody loads.

## Steps

1. Follow [`.claude/skills/new-game-mode/SKILL.md`](../../.claude/skills/new-game-mode/SKILL.md).
2. `modes/<id>/` with `meta.ts` = `catalogueMeta('<id>')` (`packages/engine/src/director/catalogue.ts:230`).
3. Register in `packages/registry/src/{server,web,bots}.ts` and set `implemented: true` in the catalogue.
4. Update director tests if the mode fills a slot (`packages/engine/src/director/plan.test.ts`).
5. `pnpm check`; `pnpm bots:host --modes <id>` + `pnpm bots`.

## If you change this

- **Hits:** [registry](../objects/modes/registry.md), [session plan](../objects/room/session-plan.md), Studio mode list.
- **Does not hit:** server room code, other modes.

## See

- Objects: [mode package](../objects/modes/mode-package.md), [ModeServer](../objects/modes/mode-server.md)
- Source: `modes/pop-quiz/src/server.ts`
