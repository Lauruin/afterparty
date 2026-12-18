---
type: object
cluster: pack
universe: live
status: verified
verified: 2026-12-16 (working tree, no commits yet)
entity: packages/pack-schema/src/items.ts
description: one quiz unit; 12 types
---

# Item

One unit of content, discriminated by `type` (12 types: mcq, truefalse, oddOneOut, ordering, matching, term, bluff, misconception, label, spotError, puzzle, opinion).

## Why this shape

Modes consume item **types**, not packs; the same mcq can be played as pop-quiz, fork or boss. Common fields (concepts, difficulty, evidence, explanation) let the director balance and the reveal teach.

## Shape

- common: `id, type, conceptIds, difficulty, bloom, slideRefs, evidence, explanation, origin`
- type fields: table in [docs/pack-format.md](../../../docs/pack-format.md) §4.2

Citations: `packages/pack-schema/src/items.ts:3`, `packages/pack-schema/src/items.ts:165`

## Connected to

- **owned-by:** [Pack](pack.md)
- **joins:** [mode packages](../modes/mode-package.md) via `ModeMeta.itemTypes`; `toQuestion` in `packages/engine/src/quiz.ts`
- **looks-like-but-is-not:** `Question` (engine): the playable view of mcq/truefalse/oddOneOut

## If you change this

- **Hits:** every mode whose `itemTypes` include the type, the validator rules, the question-writing guide, JSON schema emit.
- **Does not hit:** room state: items never enter `GameState` directly, only through mode public views.

## Surfaces

| Surface | Role |
|---|---|
| modes | read |
| director | reads difficulty/concepts |

## See

- Source: `packages/pack-schema/src/items.ts`
