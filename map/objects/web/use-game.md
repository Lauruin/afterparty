---
type: object
cluster: web
universe: live
status: verified
verified: 2026-12-16 (working tree, no commits yet)
entity: apps/web/src/net/use-game.ts
description: client room connection hook
---

# Room connection (useGame)

The React hook that joins a room and keeps a snapshot of the synced state, private/host messages, toasts and the server clock offset.

## Why this shape

Phones lock and drop: the SDK reconnects short drops; after a full leave the hook rejoins with the same player token (localStorage per code, optional `?slot=N`).

## Shape

- returns `{status, error, snapshot, priv, playerId, send, serverNow, onHostMessage, toasts, logs}`
- join timeout 8 s and "no state after join" 8 s → leave and retry (D52); every step goes to a module-level connection log (`logConnection`) shown by `ConnectionLog` on loading screens and copied into the host report
- host secret: localStorage `afterparty.host.<code>` or `#secret=` in the URL

Citations: `apps/web/src/net/use-game.ts:72`, `apps/web/src/net/use-game.ts:51`, `apps/web/src/components/ConnectionLog.tsx:10`, `apps/web/src/net/storage.ts:1`, `apps/web/src/net/snapshot.ts:1`

## Connected to

- **joins:** [GameState](../room/game-state.md), [routes](routes.md)
- **looks-like-but-is-not:** bots: a separate Node client in `apps/bots`

## If you change this

- **Hits:** every route that plays (`HostRoute`, `PlayRoute`), reconnect behaviour, clock-based countdowns.
- **Does not hit:** Studio (plain HTTP).

## Surfaces

| Surface | Role |
|---|---|
| host, phones | use |

## See

- Source: `apps/web/src/net/use-game.ts`
