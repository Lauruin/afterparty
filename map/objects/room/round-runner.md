---
type: object
cluster: room
universe: live
status: verified
verified: 2026-12-16 (working tree, no commits yet)
entity: apps/server/src/game/round-runner.ts
description: session flow: plan, rounds, scoring, results
---

# Round runner

The `ModeRuntime` that plays a session: plans with the director, then intro → bets (T6.7) → mode phases → results → shop or map → … → final, scores, and writes the session JSON.

## Why this shape

Modes are pure; the runner owns time (phase runner + 100 ms tick), publishes only changed views, and skips zero-length phases without publishing them (D33).

## Shape

- `begin` plans, `startRound` builds the `RoundContext` (live pace × the mode's `timeFactor`, D49; `ctx.settings.timeScale` is a getter, engine `withLiveTimeScale`), live speed control (T7.16, D92: `pace` is the one source of truth, mirrored to `state.pace`; `changePace` rescales the running mode phase via `runner.setRemaining` + `mode.onTimerChange`, or a paced step (`pacedStep`: bets, results with recap, shop, map; the intro is fixed) with engine `rescaleRemaining`; logged as `report.pace {start, current, changes}` and an event), `settle` advances phases, `publish` diffs views, `endRound`, `nextRound`/`startMap` (map phase, timing in `map-phase.ts`, `settings.showMap`; the `MapView`/`ShopView` types and their client parsers live in engine `phase-views.ts`), coins (`earnCoins` at round end, `PlayerState.coins`) and `startShop`/`onShop`/`endShop` (T6.2: rules in `shop-phase.ts`, eligibility from `ModeServer.powerUps`, purchases become the next round's `ctx.powerUps`, a round skipped at its intro refunds them), `ctx.finalRound` (T6.3 all-in, engine `isFinalRound`), High Stakes (T6.7: `afterIntro` opens `bets` via `shouldOpenBets`, open/call steps with `timedStep`, `lockBets` deducts stakes, `settleRoundBets` in `endRound` pays side pots by unclamped round points `roundPoints` (D78, not the floored `deltas`); a kicked player's seat leaves the table before the lock (`leaveBets`, engine `removeSeat`); table updates coalesced to one per `BETS_PUBLISH_GAP_MS`; rules in `bets-phase.ts`, table/pots/views in engine `bets*.ts`), `host:next`/`host:skipRound` act only in engine `STEP_PHASES` (shared with the remote); `onResume` re-checks whether the shop or a bets step is already done, live adaptation (T6.4: `adaptRound` in `endRound` calls `adaptAfterRound` from `adapt-phase.ts`, which finds a weak important concept via engine `adaptation.ts`, puts a `recap` into the results view, lengthens the results step by `recapExtraMs`, and swaps one item into a later round via engine `director/replan.ts`; `settings.adapt`), `finish` sends the host `report` and writes `content/sessions/<date>-<code>.json`, `playAgain` resets
- report material (D51): event log (pause/next/skip/joins/mode errors), skipped rounds, player feedback (`onFeedback`, final screen only); `report()` = `summarizeSession` + `analyzeSession` (T6.5: misconceptions, fooling lies, concept heatmap, follow-up slides; engine `session-analysis.ts`) + `calibration` (T6.3 all-in confidence vs accuracy) + item labels + feedback + events; session JSON adds `purchases`, `bets` (seats, side pots, payouts per round) and per-player `coinsEarned`/`coinsSpent`; re-sent on `host:report` and on each feedback, file rewritten 2 s after feedback

Citations: `apps/server/src/game/round-runner.ts:70`, `apps/server/src/game/round-runner.ts:106`, `apps/server/src/game/round-runner.ts:204`, `apps/server/src/game/round-runner.ts:257`, `apps/server/src/game/round-runner.ts:307`, `apps/server/src/game/round-runner.ts:350`, `apps/server/src/game/round-runner.ts:364`, `apps/server/src/server.ts:69`

## Connected to

- **owned-by:** [GameRoom](game-room.md)
- **joins:** [ModeServer](../modes/mode-server.md), [session plan](session-plan.md), [registry](../modes/registry.md)
- **looks-like-but-is-not:** `createPhaseRunner` (engine): the pure phase stepper it uses

## If you change this

- **Hits:** every mode (timing, award, privateView delivery), round-intro/results/final screens, the bets and adaptation flow tests (`round-runner-bets.test.ts`, `round-runner-adapt.test.ts`, shared `round-runner-fixture.ts`), the host report panel (`apps/web/src/host/report-text.ts` types), `round-runner.test.ts`, bots timing.
- **Does not hit:** GameRoom auth/reconnect.

## Surfaces

| Surface | Role |
|---|---|
| server | runs |
| host/phones | see its results via state |

## See

- Source: `apps/server/src/game/round-runner.ts`
