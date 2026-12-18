# apps/web/src/sprites

**Job:** the pixel-art sprite editor of the Studio (`/studio/sprites`, lazy route `routes/SpriteStudioRoute.tsx`). Draw sprite packs (idle/walk/cheer/fall, 1 to 6 frames, 16 to 64 px) that are saved automatically to `content/sprites/<id>.json` through `/api/sprites`.

**Inputs to read:** `packages/sprites/CONTEXT.md` (pack schema, pixel ops, PNG encoder), `apps/server/src/sprites.ts` (HTTP contract), `docs/art-direction.md` (look).

**Layout of the code**
- Pure logic with tests (no DOM): `editor-state.ts` (reducer, per-frame undo/redo, frame/animation ops), `tools.ts` (drawing on buffers), `doc-convert.ts` (editor doc <-> `SpritePack`, PNG encoding by `@afterparty/sprites`), `autosaver.ts` (debounce, serial requests, retry with backoff), `draft.ts` (localStorage draft `afterparty.sprites.draft.<id>`), `shortcuts.ts`, `palette.ts`.
- DOM-only thin files: `frame-codec.ts` (PNG data URL -> RGBA through a canvas), `use-paint-buffer.ts`, `use-box-size.ts`, `sprites-api.ts` (fetch).
- Hooks: `use-pack-editor.ts` (load, reducer, autosave, draft, page-hide save), `use-sprite-library.ts` (list, create, duplicate, delete), `use-tool-settings.ts`, `use-editor-shortcuts.ts`.
- One component per file; the pixel canvas is plain `<canvas>` with `image-rendering: pixelated` (no rough.js), styles in `sprite-editor.css`.

**Rules**
- Frame buffers are never mutated after creation (copy on write): buffer identity means "unchanged" (encode cache, undo history).
- The editor never imports from phone-bundle code; the route is lazy (check with `pnpm --filter @afterparty/web build` and `node apps/web/scripts/check-bundle-size.mjs`).
- Strings go through i18next under `sprites.*` in both `en.json` and `de.json`.

**Check:** `pnpm --filter @afterparty/web exec vitest run src/sprites src/i18n`, `pnpm --filter @afterparty/web typecheck`, `pnpm exec biome check apps/web/src/sprites`.
