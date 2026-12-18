# packages/registry: mode registry contract

One job: list implemented modes. `./server` (ModeServer list + director catalogue with `implemented`), `./web` (lazy host/controller loaders + i18n strings), `./bots`. [README.md](README.md).

## Inputs
- `src/server.ts`, `src/web.ts`, `src/bots.ts`; map card [../../map/objects/modes/registry.md](../../map/objects/modes/registry.md)

## Check
`pnpm --filter @afterparty/registry test` (every mode registered on all three sides with en+de strings).
