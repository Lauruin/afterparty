---
name: new-game-mode
description: Implement an Afterparty game mode (server logic, host view, phone controller, bot, tests) following docs/game-modes.md and the mode interface in docs/architecture.md. Use when a PLAN.md task says "Mode `<id>`" or the user asks to add or build a game mode.
---

# new-game-mode

**Read first:** the mode's section in `docs/game-modes.md`, `docs/architecture.md` §2 and §6 (package shape, interface) and §7 (scoring, matching), `docs/agent-rules.md`. If the mode is not in game-modes.md, write its spec there first (including learning value, `secondsPerItem`, player limits, phases, scoring) and ask the user to approve it before coding.

**Reference implementation:** `modes/pop-quiz` (after M1). Copy its structure; don't copy its rules.

## Steps

1. **Package:** create `modes/<id>/` with `package.json` (`@afterparty/mode-<id>`, `"type": "module"`, `exports` for `./meta`, `./server`, `./host`, `./controller`, `./bot`), `tsconfig.json` extending the base, `src/` files as in architecture §2.
2. **`src/meta.ts`:** fill `ModeMeta` exactly from the overview table and section in game-modes.md. No React, Phaser or Node imports.
3. **`src/logic.ts`:** pure functions: `createState(items, players, rng)`, one function per player action (`submitAnswer(state, playerId, data, now) → state`), `scoreItem(state) → ScoreEvent[]`, `publicView(state, phase)`, `privateView(state, phase, playerId)`. No timers, no I/O.
4. **`src/logic.test.ts`:** cover
   - happy path for 1 player and for many players
   - an invalid or duplicate submission is ignored
   - scoring numbers match game-modes.md
   - **secret test:** walk through every phase with a fixture and assert that `publicView` contains no correct answer, author or secret before the reveal phase (serialise to JSON and search for the secret strings)
   - edge cases listed in the mode's section
5. **`src/server.ts`:** implement `ModeServer` by wiring `logic.ts` into `phases`, `onMessage` (validate `data` with a Zod schema per message type), `publicView` and `privateView`. Durations come from the spec, multiplied by the live `settings.timeScale` **when the phase starts** (`durationMs: () => scaled(MS, ctx.settings)`, never a constant computed in `phases()`; the presenter can change the pace mid-game, D92). If the mode keeps its own per-item limit (speed points, guess window, hints), implement `onTimerChange` with `shiftLimit`.
6. **`src/controller.tsx`:** phone UI from `packages/theme` components only. Tap targets ≥ 48 px, fits 360×640, works with `prefers-reduced-motion`, all strings via `t()`. Show a clear state for "waiting", "answer locked", "reveal: you were right or wrong, +points".
7. **`src/host.tsx`:** big-screen UI. DOM for text-heavy screens; for `hostRenderer: 'phaser'`, mount a scene via the shared Phaser host component. Respect the projector rules (font minimums, colour + shape). Reveal always shows the explanation and the source slide thumbnail.
8. **`src/bot.ts`:** `createBot({ accuracy, rng })` → reacts to the mode's private and public views with plausible delays. Used by `pnpm bots` and the playtest.
9. **`src/i18n/en.json`:** all strings (title, rules line, phase prompts, toasts).
10. **Register** the mode in `packages/registry` (server and web entries).
11. **Director:** confirm the mode's slot mapping in architecture §8.3 and add or adjust director tests so the mode can be planned.
12. **Run** `pnpm check`, then the `playtest` skill with the example pack and a plan that contains this mode (`--modes <id>`). Look at the screenshots.

## Done checklist (copy into the progress log entry)

- [ ] Spec in game-modes.md matches the implementation (update the doc if you had to deviate, and log it in PLAN.md §12)
- [ ] `pnpm check` passes; logic coverage ≥ 90%
- [ ] Secret test passes
- [ ] Works with 1 player (if `minPlayers` is 1), with `bestPlayers` max, and with `maxPlayers` (bots)
- [ ] Teams variant works (if `teamsAbove` is set)
- [ ] Reconnect during an answer phase keeps the player's submission
- [ ] Late joiner sees a sensible screen
- [ ] Host screenshots readable at 1920×1080 and 1280×720; phone at 360×640 and 390×844
- [ ] `prefers-reduced-motion` respected
- [ ] No console errors in the playtest
