---
type: object
cluster: room
universe: live
status: verified
verified: 2026-12-17 (working tree, no commits yet)
entity: apps/server/src/accounts/store.ts
description: optional player accounts (store, auth routes, XP at session end)
---

# Player accounts

Optional login (username + password, no e-mail) so XP, level and unlocked looks follow a player across phones and servers (T7.15, D91). Guests keep the device profile (`apps/web/src/profile/`).

## Why this shape

One JSON file under the content dir held in memory (`AccountStore`): every change is synchronous in memory (so "name free?" and the insert cannot interleave), then `save()` writes atomically (temp + rename, mode 0600) with one write at a time. Passwords are scrypt hashes with per-user salt and stored parameters (so an exported hash verifies elsewhere); login tokens are random and stored only as SHA-256. The XP/level/unlock rules are one pure module shared by server and web (`@afterparty/theme/progress`).

## Shape

- `accounts/password.ts` (scrypt hash/verify, dummy verify for unknown names), `rules.ts` (username = player-name filter unchanged, 2-16 chars, case-insensitive key; password 8-200), `tokens.ts`, `schemas.ts` (file, export file, bodies), `store.ts`, `award.ts` (XP per account, best seat once), `routes.ts`
- Limits (`rate-limit.ts`, D91): per client address (IPv6 by /64; `X-Forwarded-For` only from a `TRUST_PROXY` peer, compose sets `private`) and per target (`name:<key>` for login/import, refunded on a right password; `session:<token>` for change/delete). Imported hashes may cost at most `DEFAULT_SCRYPT`.
- HTTP: `POST /api/account/register|login|logout|password|import`, `GET|DELETE /api/account`, `GET /api/account/export` (Bearer token); `GET /api/accounts`, `DELETE /api/accounts/:id` (Studio). Error bodies are codes (`wrong-credentials`, `username-taken`, …) the web translates.
- Room: join option `accountToken` (never synced) → `PlayerRecord.accountId` (lobby rejoin may change it); `PlayerState.level` badge; `avatar:set`/`avatar:reroll` limited to the account's unlocks; entering `final` awards XP (`<code>:<n>` key, once per finished session).
- Web: `apps/web/src/account/` (`account-store.ts` token + cached view in localStorage `afterparty.account`, `AccountSheet` and forms, `AccountButton` on `/` and the phone lobby), Studio `AccountsCard`.

Citations: `apps/server/src/accounts/store.ts:55`, `apps/server/src/accounts/routes.ts:107`, `apps/server/src/game/game-room.ts:230`, `packages/theme/src/stickman/progress.ts:1`

## Connected to

- **joins:** [GameRoom](game-room.md) (link at join, award at `final`), [GameState](game-state.md) (`level`), [messages](messages.md) (`accountToken`)
- **looks-like-but-is-not:** Studio auth (loopback / `STUDIO_PASSWORD`), which protects only the moderation routes

## If you change this

- **Hits:** `accounts/*.test.ts`, `game/game-room-accounts.test.ts`, the export file format (old exports must still import: bump `version` and accept both), README privacy note, both i18n files (`account.*`, `studio.accounts.*`).
- **Does not hit:** mode rules, scoring, session result files.
