---
type: object
cluster: modes
universe: live
status: verified
verified: 2026-12-16 (working tree, no commits yet)
entity: modes/pop-quiz/package.json
description: one game mode package
---

# Mode package

One folder per game mode (`modes/<id>`, `@afterparty/mode-<id>`) with exports `./meta ./server ./host ./controller ./bot ./i18n/{en,de}`.

## Why this shape

One folder, one job: a mode is added or changed without touching the others; the exports map keeps server code out of the browser and vice versa.

## Shape

- `meta.ts` = `catalogueMeta(id)`; `logic.ts` pure rules + `logic.test.ts` (incl. secret test); `server.ts`; `host.tsx`; `controller.tsx`; `bot.ts`; Phaser modes add `scene.ts`
- built: all 13 modes (pop-quiz, fork-in-the-road, boss-battle, label-it, put-in-order, spot-the-mistake, piece-together, fake-out, confidently-wrong, dont-say-it, sketch-it, match-up, where-do-you-stand); UI-only constants live in `src/constants.ts` so phones do not bundle the engine
- optional hooks: `onHostAction`, `moderationQueue`, `hostSync` (D59, D62); teams via `RoundPlayer.team` (D60)

Citations: `modes/pop-quiz/src/logic.ts:1`, `modes/pop-quiz/src/server.ts:1`, `modes/boss-battle/src/scene.ts:1`

## Connected to

- **joins:** [ModeServer](mode-server.md), [registry](registry.md), [theme](../web/theme.md)
- **looks-like-but-is-not:** the spec in [docs/game-modes.md](../../../docs/game-modes.md) (rules, not code)

## If you change this

- **Hits:** its registry entries, director catalogue row, game-modes.md section, i18n keys.
- **Does not hit:** other modes (shared pieces live in engine `quiz.ts`/`slides.ts` and theme components).

## Surfaces

| Surface | Role |
|---|---|
| server | server.ts |
| host | host.tsx |
| phones | controller.tsx |
| bots | bot.ts |

## See

- Source: `modes/CONTEXT.md`
