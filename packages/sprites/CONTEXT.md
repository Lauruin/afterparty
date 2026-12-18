# packages/sprites: pixel-art sprite pack contract

One job: the pure, DOM-free core of the sprite editor: the sprite pack format (Zod `spritePackSchema`, constants, ids), animation timing (`frameAt`, `animationForPose`), pixel operations on RGBA buffers (line, flood fill, mirror, shift, palette and hex helpers) and a tiny PNG encoder for blank frames. No canvas, no DOM, no Node imports: it runs in the server, the web app and Phaser alike.

A sprite pack is a named set of square pixel animations (`idle` required; `walk`, `cheer`, `fall` optional; 1-6 frames each; 16/24/32/48/64 px). Frames are PNG data URLs. Packs live on the server in `content/sprites/<id>.json` (`apps/server/src/sprites.ts`), are drawn in the Studio editor and rendered by `StickFigure` and the Phaser figure textures via the active pack in `@afterparty/theme`.

## Inputs
- Consumers: `apps/server/src/sprites.ts` (store + routes), `apps/web/src/sprites/` (editor, `useSessionSprites`), `packages/theme/src/sprites/active-pack.ts`.
- Pixel ops work on `Uint8ClampedArray` RGBA (4 bytes per pixel, row-major), so they run unchanged on canvas `ImageData.data`.

## Check
`pnpm --filter @afterparty/sprites test`, `pnpm --filter @afterparty/sprites typecheck`, `pnpm exec biome check packages/sprites`.
