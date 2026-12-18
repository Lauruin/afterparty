---
type: process
status: verified
verified: 2026-12-16 (working tree)
consumes: [../objects/pack/pack.md, ../objects/room/messages.md]
produces: [../objects/room/game-state.md]
description: Studio start → lobby → planned rounds → final → play again
---

# session-lifecycle

One game from "Start session" to the podium.

## Input → Movement → Output

Studio posts `{packSlug, setup}`; the server creates a room and returns code + host secret. Players join in the lobby; `host:begin` plans rounds with the director and the round runner plays them. Output: final scores in state and `content/sessions/<date>-<code>.json`.

## Why this shape

Planning happens at Begin with the real player count; room lifecycle (GameRoom) and game flow (round runner) are split so either can be tested alone.

## Steps

1. `POST /api/sessions` → `createSession` (`apps/server/src/game/sessions.ts`), body schema `apps/server/src/game/messages.ts:83`.
2. Host opens `/host/<code>` with the secret; phones `/play/<code>` with a player token (`apps/server/src/game/game-room.ts:179`).
3. `host:begin` → `begin()` → `plan()` (`apps/server/src/game/round-runner.ts:149`, `packages/engine/src/director/plan.ts:389`).
4. Per round: intro 5 s → `startRound` → phases via `settle`/`publish` → `endRound` results 8 s (`round-runner.ts:198`, `:236`, `:268`).
5. `finish` → `final`, session JSON (`round-runner.ts:290`, `:302`); `host:playAgain` → lobby.

## If you change this

- **Hits:** host and phone screens per room phase, bots, `round-runner.test.ts`, `game-room.test.ts`.
- **Does not hit:** pack files, mode rules.

## See

- Objects: [GameRoom](../objects/room/game-room.md), [round runner](../objects/room/round-runner.md), [session plan](../objects/room/session-plan.md)
- Source: `apps/server/src/game/round-runner.ts`
