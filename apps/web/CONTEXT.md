# apps/web: web app contract

One job: every screen (join, phone `/play`, host `/host`, `/studio`, `/dev/theme`). Overview: [README.md](README.md).

## Inputs
- Reference: [../../docs/agent-rules.md](../../docs/agent-rules.md) (i18n, projector/phone rules), [../../docs/art-direction.md](../../docs/art-direction.md)
- Map cards: [../../map/objects/web/](../../map/objects/web/_index.md)
- Key files: `src/net/use-game.ts` (room connection, clock, rejoin), `src/routes/HostRoute.tsx`, `src/routes/PlayRoute.tsx`, `src/routes/StudioRoute.tsx` (Studio home hub), `src/routes/Studio{Create,Play,Options}Route.tsx`, `src/studio/{menu.ts,StudioLayout.tsx,StudioNav.tsx,use-packs.ts,session-body.ts}` (Studio menu, shell, pack list, POST /api/sessions body), `src/components/Stage.tsx` (1920×1080 scaled stage), `src/i18n/{en,de}.json`, `src/sprites/` (pixel sprite editor, route studio/sprites; `use-session-sprites.ts` loads the session pack, see its CONTEXT.md), `src/studio/SpritePackSelect.tsx` (Studio "Characters" picker)

Do NOT load: server code; mode internals unless the task is about that mode.

## Process
1. Every user-facing string via `t()`, key in both `en.json` and `de.json` (a test compares them).
2. Mode screens live in `modes/<id>/src/{host,controller}.tsx`, loaded through `@afterparty/registry/web`.
3. Keep the phone bundle small: heavy code only in lazy routes.

## Check
`pnpm check`, then `pnpm --filter @afterparty/web build` and `node apps/web/scripts/check-bundle-size.mjs` (controller < 200 KB gzip).
