---
type: object
cluster: web
universe: live
status: verified
verified: 2026-12-17 (working tree, no commits yet)
entity: packages/sprites/src/pack.ts
description: user-drawn pixel sprite packs (format, store, editor, rendering)
---

# Sprite packs

A named set of small square pixel animations (`idle` required; `walk`, `cheer`, `fall` optional; 1-6 frames; 16/24/32/48/64 px) drawn in the Studio at `/studio/sprites`. A session can pick one pack; host and phones then draw every player's character with it instead of the stick figure.

## Why this shape

Frames are PNG data URLs inside one JSON file per pack, so a pack is one self-contained, hand-editable, backup-friendly file and the browser needs no extra asset route. The pure core (`@afterparty/sprites`) has no DOM so server, web and Phaser share one schema. The pack id lives in synced room state (`spritePack`), so a late join or reconnect loads the pack with no extra message.

## Shape

- format: `spritePackSchema` (strict Zod) in `packages/sprites`; file `content/sprites/<id>.json` (`SPRITES_DIR`), id = `SPRITE_ID_RE`
- server: `apps/server/src/sprites.ts` (`SpriteStore`, `spriteRoutes`): `GET /api/sprites` and `PUT`/`DELETE /api/sprites/:id` under the Studio auth, `GET /api/sprites/:id` public (phones need it); `POST /api/sessions` drops an unknown `settings.spritePack`
- state: `GameState.spritePack` ('' = none), mirrored in `GameSnapshot.spritePack`
- client: `useGame` calls `useSessionSprites(snapshot.spritePack)` (fetch, validate, decode frames, then `setActiveSpritePack`); the Studio picker is `apps/web/src/studio/SpritePackSelect.tsx`
- rendering: `StickFigure` returns `SpriteFigure` when a pack is active and the player has no drawn face/body (`face`); Phaser uses `ensureSpriteTexture` inside `ensureFigureTexture`; player colour shows as a ring under the sprite

Citations: `packages/sprites/src/pack.ts:1`, `apps/server/src/sprites.ts:1`, `apps/web/src/sprites/use-session-sprites.ts:1`, `packages/theme/src/sprites/active-pack.ts:1`, `apps/web/src/studio/SpritePackSelect.tsx:1`

## Connected to

- **joins:** [GameState](../room/game-state.md), [useGame](use-game.md), [theme](theme.md), [routes](routes.md)
- **looks-like-but-is-not:** the drawn face/body (`PlayerState.drawn`), which keeps priority over a sprite

## If you change this

- **Hits:** `packages/sprites`, `apps/server/src/sprites.ts`, the editor in `apps/web/src/sprites/`, `StickFigure`, `ensureFigureTexture`, saved packs on disk (the schema is `version: 1`), both i18n files.
- **Does not hit:** modes, scoring, the pack (quiz) format.

## Surfaces

| Surface | Role |
|---|---|
| Studio editor | writes |
| host, phones | read |

## See

- Source: `packages/sprites/src/pack.ts`
