---
type: object
cluster: room
universe: live
status: verified
verified: 2026-12-16 (working tree, no commits yet)
entity: apps/server/src/game/state.ts
description: public synced state of one room
---

# GameState (synced room state)

The Colyseus schema every client receives: room phase, round/mode fields, `modeView` JSON, players.

## Why this shape

Everything in it is public. Modes stay plain TypeScript by publishing one JSON string (`modeView`); secrets go through private/host messages instead (D9, D10).

## Shape

- fields: `code, packSlug, spritePack, theme, phase, locked, paused, pace, roundIndex, roundCount, modeId, modePhase, phaseEndsAt, modeView, planView, players`
- `PlayerState = {id, name, avatar, score, connected, drawn, drawnKind, team, coins, level}` (`coins` = power-up balance, T6.2; `level` = account level badge, 0 = guest, T7.15; the account itself is never synced)
- phases: lobby → planning → round-intro → round → round-results → shop (T6.2, when power-ups are on and someone can afford one; host shows the map) or map (T6.1) (neither after the last round) → round-intro → bets (T6.7: player-vs-player rounds when ≥ 2 connected players have points; `modePhase` = `open`/`call`) → round → … → final (→ ended)
- bets `modeView` = engine `BetsView` (public on purpose, poker style: every seat's tier, stake, fold); results `modeView.pot` = `{[id]: {stake, payout}}`
- shop `modeView` = map walk + `{ready, total}`; who bought what and fifty-fifty's removed options never enter the state (secret test in `round-runner.test.ts`)

- `theme` (T7.17): theme id from the Studio setting (`''` = default), applied on host, phones and remote by `useApplyTheme` in `use-game.ts`

Citations: `apps/server/src/game/state.ts:11`, `apps/server/src/game/state.ts:27`, `apps/server/src/game/state.ts:40`

## Connected to

- **owned-by:** [GameRoom](game-room.md)
- **joins:** [round runner](round-runner.md) writes round fields; web `toSnapshot` (`apps/web/src/net/snapshot.ts`) reads it
- **looks-like-but-is-not:** `private` messages (per player, from `privateView`)

## If you change this

- **Hits:** the state-key test in `game-room.test.ts`, `apps/web/src/net/snapshot.ts`, bots (`apps/bots/src/*.ts`), every host/phone screen switch on `phase`.
- **Does not hit:** mode logic (modes only return views; they never touch the schema).

## Surfaces

| Surface | Role |
|---|---|
| server | writes |
| host, phones, bots | read |

## See

- Source: `apps/server/src/game/state.ts`
