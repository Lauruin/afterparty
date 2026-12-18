# packages/engine: pure game logic contract

One job: framework-free logic (phase runner, scoring, clock, RNG, matching, text filter, director, `ModeServer` types, quiz/slide helpers). [README.md](README.md).

## Inputs
- Reference: [../../docs/architecture.md](../../docs/architecture.md) §6–§8
- Map cards: [../../map/objects/modes/mode-server.md](../../map/objects/modes/mode-server.md), [../../map/objects/room/session-plan.md](../../map/objects/room/session-plan.md)
- Key files: `src/mode.ts`, `src/phase-machine.ts`, `src/scoring.ts`, `src/director/{plan,catalogue}.ts`

## Process
No I/O, no timers, no React. Every function has a Vitest test next to it.

## Check
`pnpm --filter @afterparty/engine test` (coverage target ≥ 90 %) and `pnpm check`.
