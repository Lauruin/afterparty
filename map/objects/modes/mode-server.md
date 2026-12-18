---
type: object
cluster: modes
universe: live
status: verified
verified: 2026-12-16 (working tree, no commits yet)
entity: packages/engine/src/mode.ts
description: server-side mode interface
---

# ModeServer and RoundContext

The interface every mode implements on the server, and what the runtime gives it for one round.

## Why this shape

Keeps modes pure and testable: state + input → state; timers, sockets and scoring storage stay in the runtime.

## Shape

- `ModeServer {meta, createState, phases, onMessage(…, phaseId), publicView, privateView?, onHostAction?, hostSync?, moderationQueue?, powerUps?(items), onTimerChange?(…, phaseId, {fromMs, toMs}), onPlayerJoin?}`
- live pace (T7.16, D92): `ctx.settings.timeScale` changes during the round; scaled durations are closures read when the phase starts (`scaled(MS, ctx.settings)`); all 13 modes move their per-item `limitMs` (dont-say-it/sketch-it: the guess turn's) in `onTimerChange` with engine `shiftLimit`
- `RoundContext {roundIndex, items, players(), pack, rng, settings, finalRound, powerUps, now, award, log, sendPrivate, sendHost, toast}`
- power-ups (T6.2): `powerUps?(items)` lists what works in the round (pop-quiz: all three, fifty-fifty only with a 4-option question; spot-the-mistake: shield + double); the mode applies `ctx.powerUps` itself with engine `power-ups.ts` and keeps them out of `publicView`
- `finalRound` (T6.3): pop-quiz adds a `wager` phase per item when `finalRound && settings.allIn`
- phase duration 0 = skipped

Citations: `packages/engine/src/mode.ts:15`, `packages/engine/src/mode.ts:45`, `packages/engine/src/phase-machine.ts:1`

## Connected to

- **joins:** [round runner](../room/round-runner.md), [mode packages](mode-package.md)
- **looks-like-but-is-not:** `ModeRuntime` (server plug-in for the whole session)

## If you change this

- **Hits:** all 7 mode `server.ts` files, the round runner, architecture.md §6.
- **Does not hit:** web mode props (`HostProps`/`ControllerProps` in the theme).

## Surfaces

| Surface | Role |
|---|---|
| modes | implement |
| server | calls |

## See

- Source: `packages/engine/src/mode.ts`
