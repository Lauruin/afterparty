# packages/pack-schema: pack format contract

One job: the executable pack format (Zod schemas, `loadPack`, `validatePack`, `pnpm pack:validate`). [README.md](README.md).

## Inputs
- Reference: [../../docs/pack-format.md](../../docs/pack-format.md) (keep both in sync in the same change)
- Map cards: [../../map/objects/pack/](../../map/objects/pack/_index.md)

## Check
`pnpm --filter @afterparty/pack-schema test`; `pnpm emit-schema` if schemas changed; `pnpm pack:validate content/examples/bike-gears/pack` 0 errors.
