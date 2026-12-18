---
type: object
cluster: web
universe: live
status: verified
verified: 2026-12-17 (working tree, no commits yet)
entity: packages/theme/src/index.ts
description: UI kit, figures, slide helpers, mode prop types
---

# Theme

The look: themes (scribble "Doodle on the deck" default, clean, neon), tokens, rough.js/crisp components, answer shapes, stick figures, slide overlays, quiz widgets, `PhaserStage`, sounds, and the mode prop types.

## Why this shape

All modes look alike and obey the projector/phone rules because they share these parts; strings come in as props so the theme needs no i18n.

## Shape

- `HostProps` / `ControllerProps` (mode web contract)
- `SlideView`/`SlideThumb` overlays by bbox
- `./phaser` and `./sound` only for the host
- `SessionMap` (T6.1, D68): doodle round map with walking figures, pure geometry in `map/map-layout.ts`; the host wraps it in `HostMap`, phones use `PhoneMap`
- layout tokens (`space`, `fontSize`, `radius`, `headerHeight`, `CATEGORY_STYLE`) + `TopBar`/`Wordmark`/`Chip` (D57)
- themes (T7.17, D94, D95): `themes/` registry (`scribble` default, `clean`, `neon` dark), tokens as CSS variables (`colors.*` = `var(--…)`), render style `rough`/`crisp` read by `sketch()` (`crisp.ts` geometry), `SketchBox`/`SketchButton` (`crisp-surface.ts`), `AnswerShape`, `StickFigure` (no boil when crisp), `CategorySymbol` and `ControlIcon` (host controls; both draw crisp line icons via `LineIcon`); active theme = module store (`setActiveTheme`, `useTheme`, `useApplyTheme`), canvas helpers `canvasColor`/`canvasFont`; `./theme-ids` subpath for the server
- theme checks (`themes.test.ts`): text contrast, `readableOn` labels on answer fills, answer colours apart under simulated colour blindness (`cvd.ts`); `glow` (focus, the pick, correct; `crispSurface({ glow })`; a disabled `glow` button = the locked pick keeps its colour in every theme, rough via `button-colours.ts`) and `font.numeric` (`.ap-num`, countdown) per theme; on-screen pen colours of drawings follow the theme (`sketchInk`), exported SVGs keep `SKETCH_COLORS`

Citations: `packages/theme/src/mode-ui.ts:34`, `packages/theme/src/mode-ui.ts:41`, `packages/theme/src/components/SlideView.tsx:160`, `packages/theme/src/phaser/PhaserStage.tsx:9`, `packages/theme/src/components/TopBar.tsx:1`

## Connected to

- **joins:** [mode packages](../modes/mode-package.md), [routes](routes.md)
- **looks-like-but-is-not:** `docs/art-direction.md` (the spec it implements)

## If you change this

- **Hits:** every mode view and route, `/dev/theme`, the bundle size.
- **Does not hit:** server code.

## Surfaces

| Surface | Role |
|---|---|
| web, modes | import |

## See

- Source: `packages/theme/src/index.ts`
