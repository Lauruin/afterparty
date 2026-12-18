---
type: object
cluster: room
universe: live
status: verified
verified: 2026-12-16 (working tree, no commits yet)
entity: apps/server/src/game/messages.ts
description: Zod schemas for messages and setup
---

# Messages and session setup

Zod schemas for every client→server message, join options and the `POST /api/sessions` body (incl. `setup.settings`).

## Why this shape

The server is authoritative: nothing reaches room logic unvalidated (agent-rules rule 10).

## Shape

- client: `ping, mode {type,data}, avatar:reroll (server roll over all looks; the web dice no longer sends it), avatar:set {color,accessory} (T7.8; lobby; guests: known values only, logged-in players: only the account's unlocks, T7.15; the dice rolls an unlocked look on the phone, `randomUnlockedLook`); player join options may carry `accountToken` ([accounts](accounts.md)), shop:buy {powerUp|null} (T6.2), bets:act {choice: fold|call|10|25|50|100} (T6.7), feedback, host:begin|next|skipRound|pause|resume|kick|lock|hide|voidItem|rerollRound|playAgain|…`, `host:pace {pace: PACE_STEPS}` (T7.16, D92; room-wide token bucket `PACE_BURST`/`PACE_PER_SECOND` in GameRoom)
- server: `pong, private, host, toast, kicked, welcome`
- setup: `{kind auto|guided|manual, durationMin, vibe, …, manualRounds, settings {timeScale (= starting pace, `PACE_STEPS`), qteEnabled, phoneAnswerText, showMap, powerUps, allIn, bets, adapt, spritePack, theme}}` (`theme` = `THEME_IDS` from `@afterparty/theme/theme-ids`, T7.17) (new toggles default on in `DEFAULT_SETTINGS`)
- `private` carries mode data, or the shop (`{kind:'shop', …}`, engine `ShopPrivate`/`parseShopPrivate`) during the shop phase

Citations: `apps/server/src/game/messages.ts:30`, `apps/server/src/game/messages.ts:56`, `apps/server/src/game/messages.ts:83`

## Connected to

- **owned-by:** [GameRoom](game-room.md)
- **joins:** [session plan](session-plan.md) (setup is the director input)
- **looks-like-but-is-not:** mode message payloads: validated inside each mode `server.ts`

## If you change this

- **Hits:** `GameRoom.dispatch`, the web `send` calls, Studio request body, architecture.md §5.
- **Does not hit:** mode-specific messages (add those to the mode, not here).

## Surfaces

| Surface | Role |
|---|---|
| server | validates |
| web/bots | send |

## See

- Source: `apps/server/src/game/messages.ts`
