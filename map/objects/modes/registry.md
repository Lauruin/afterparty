---
type: object
cluster: modes
universe: live
status: verified
verified: 2026-12-16 (working tree, no commits yet)
entity: packages/registry/src/server.ts
description: which modes exist, per side
---

# Mode registry

The list of implemented modes, split by side: `./server` (ModeServer list + director catalogue), `./web` (lazy host/controller loaders, i18n strings), `./bots`.

## Why this shape

Server and web must never import each other's halves; separate entry points enforce it, and lazy loaders keep phones light.

## Shape

- `serverModes`, `directorModes`, `implementedModeIds`
- `hostLoaders`, `controllerLoaders`, `modeStrings` (merged into i18next under `mode.<id>.*`)
- `botFactories`

Citations: `packages/registry/src/server.ts:12`, `packages/registry/src/server.ts:27`, `packages/registry/src/web.ts:24`, `packages/registry/src/web.ts:34`, `packages/registry/src/web.ts:45`

## Connected to

- **joins:** [mode packages](mode-package.md), [session plan](../room/session-plan.md), web `ModeView.tsx`, Studio mode list
- **looks-like-but-is-not:** `MODE_CATALOGUE`: metadata for all 13 modes, implemented or not

## If you change this

- **Hits:** which modes the director may pick, Studio's "choose rounds" buttons, bots, the registry test.
- **Does not hit:** mode logic.

## Surfaces

| Surface | Role |
|---|---|
| server, web, bots | read |

## See

- Source: `packages/registry/src/server.ts`
