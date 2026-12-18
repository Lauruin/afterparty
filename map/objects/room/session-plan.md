---
type: object
cluster: room
universe: live
status: verified
verified: 2026-12-16 (working tree, no commits yet)
entity: packages/engine/src/director/plan.ts
description: director: pack + setup → rounds
---

# Session plan (Director)

The **Director** turns pack + setup + player count into rounds (`DirectedRound[]`: modeId, itemIds, reason, slot).

## Why this shape

Auto mode by default: arc templates by duration, slot preferences, concept coverage and difficulty fit; pure and seeded so plans are reproducible.

## Shape

- slots opener/slide/social/speed/breather/creative/main/finale, prefs in `SLOT_PREFS`
- fork-in-the-road reserves difficulty-3 items (`pickForMode`)
- mode metadata: `MODE_CATALOGUE` (+ `implemented` from the registry)

Citations: `packages/engine/src/director/plan.ts:25`, `packages/engine/src/director/plan.ts:255`, `packages/engine/src/director/plan.ts:389`, `packages/engine/src/director/catalogue.ts:51`

## Connected to

- **joins:** [round runner](round-runner.md) (calls `plan`), [registry](../modes/registry.md) (`directorModes`)
- **looks-like-but-is-not:** `planView` in state (only modeId/itemCount for clients)

## If you change this

- **Hits:** which modes appear in Auto sessions, item allocation, director tests (`plan.test.ts`), intro reason strings (`director.reason.*` i18n keys).
- **Does not hit:** manual sessions with explicit itemIds (taken as they are, only warnings).

## Surfaces

| Surface | Role |
|---|---|
| server | calls |
| Studio | configures via setup |

## See

- Source: `packages/engine/src/director/plan.ts`
