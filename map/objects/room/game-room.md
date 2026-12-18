---
type: object
cluster: room
universe: live
status: verified
verified: 2026-12-16 (working tree, no commits yet)
entity: apps/server/src/game/game-room.ts
description: room lifecycle, identity, auth
---

# GameRoom

The Colyseus room for one session: auth (host secret, player token), join/rejoin/reconnect, kick, lock, pause, rate limits, disposal.

## Why this shape

Lifecycle and identity are separated from game flow: GameRoom forwards everything after `host:begin` to a `ModeRuntime` plug-in, so the flow is testable with a fake room.

## Shape

- created only via `POST /api/sessions` (one-time ticket)
- `RoomHandle` = what the runtime may use (state, pack, setup, seed, timers, sendPrivate/sendHost/toast)

Citations: `apps/server/src/game/game-room.ts:179`, `apps/server/src/game/game-room.ts:201`, `apps/server/src/game/game-room.ts:400`, `apps/server/src/game/game-room.ts:530`, `apps/server/src/game/mode-runtime.ts:10`

## Connected to

- **owns:** [GameState](game-state.md)
- **joins:** [round runner](round-runner.md) through `ModeRuntime`; [accounts](accounts.md) (account link at join, XP award when the phase becomes `final`)
- **looks-like-but-is-not:** the round runner (game flow lives there)

## If you change this

- **Hits:** reconnect and kick tests (`game-room.test.ts`), `use-game.ts` rejoin logic, bots join options.
- **Does not hit:** mode rules and scoring.

## Surfaces

| Surface | Role |
|---|---|
| server | runs |
| host/phones | connect |

## See

- Source: `apps/server/src/game/game-room.ts`
