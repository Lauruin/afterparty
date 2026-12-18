---
type: object
cluster: pack
universe: live
status: verified
verified: 2026-12-17 (working tree, no commits yet)
entity: packages/pack-schema/src/load.ts
description: content folder of one deck, loaded via loadPack
---

# Pack (PackRuntime)

A **pack** is everything one deck needs to be played: the folder `content/packs/<slug>/`, loaded into memory as `PackRuntime`.

## Why this shape

Content and game are separate: the AI writes files once, the engine only reads them through `loadPack`, so packs stay editable by hand and by Studio overrides without code changes.

## Shape

- `PackRuntime = {dir, slug, ingest, pack, items, disabledItems, overrides, orphanedOverrides}`
- files: `ingest.json`, `pack.json`, `items/<type>.json`, `overrides.json`, `slides/NNN.{png,webp}`
- format spec: [docs/pack-format.md](../../../docs/pack-format.md)

Citations: `packages/pack-schema/src/load.ts:18`, `packages/pack-schema/src/load.ts:260`, `packages/pack-schema/src/pack.ts:37`, `packages/pack-schema/src/validate.ts:426`

## Connected to

- **owns:** [Item](item.md), [Ingest](ingest.md)
- **owned-by:** the server `PackStore` (`apps/server/src/packs.ts`)
- **joins:** [session plan](../room/session-plan.md) (director picks item ids from `pack.items`)
- **looks-like-but-is-not:** a session result in `content/sessions/` (written by the round runner)

## If you change this

- **Hits:** the validator (`validate.ts`), every mode that reads `ctx.pack`, the `generate-pack`/`review-pack` playbooks, `docs/pack-format.md`, `generated/*.schema.json` (`pnpm emit-schema`), the in-app generator's model schemas (`packages/generator/src/schemas.ts` derives plan and draft-item schemas from `packSchema`/`itemSchemas`).
- **Does not hit:** the web app: it only sees slide URLs and public views, never the pack itself.

## Surfaces

| Surface | Role |
|---|---|
| server | reads (Studio API, room creation) |
| bots | reads (to know correct answers) |
| agents | write (generate-pack) |
| generator | writes `pack.json`, `items/*.json`, `review.md` (in-app, `packages/generator`); `meta.generator` records provider, model, instructions, slide selection |

## See

- Source: `packages/pack-schema/src/load.ts`
