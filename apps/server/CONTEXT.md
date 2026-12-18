# apps/server: game server contract

One job: host rooms and the HTTP API; authoritative game state. What it is and its env vars: [README.md](README.md).

## Inputs
- Reference (every change): [../../docs/agent-rules.md](../../docs/agent-rules.md), [../../docs/architecture.md](../../docs/architecture.md) §3–§5, §9–§12
- Map cards: [../../map/objects/room/](../../map/objects/room/_index.md)
- Key files: `src/game/game-room.ts` (joins, identity, host messages), `src/game/round-runner.ts` (session flow), `src/game/state.ts` (synced schema), `src/game/messages.ts` (Zod), `src/http.ts` (API)

Do NOT load: `apps/web`, mode host/controller files (the server never imports them).

## Process
1. Mode rules belong in `modes/*/src/logic.ts`, not here; the server only wires them (`ModeServer`).
2. Every new message or HTTP body gets a Zod schema in `messages.ts`/`http.ts`.
3. Never put secrets into `state` (see agent-rules golden rule 3).

## Check
`pnpm --filter @afterparty/server test` and `pnpm check` pass; for flow changes also `pnpm bots:host` + `pnpm bots` run a session to `final`.
