# Testing strategy

Which tool tests which layer. Part of the plan ([CONTEXT.md](CONTEXT.md)); section numbers (§) are kept from the former single PLAN.md.

## 10. Testing strategy

| Layer                                                                 | Tool                                       | What                                                                                                                              |
| --------------------------------------------------------------------- | ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| Pure logic (engine, director, scoring, mode server logic, validators) | Vitest                                     | Unit tests; aim for ≥ 90% coverage in `packages/engine`                                                                           |
| Room behaviour                                                        | @colyseus/testing + Vitest                 | Join, reconnect, phase transitions, no secrets in state (snapshot the state in every phase and assert that no answer fields leak) |
| Mode end-to-end                                                       | `pnpm bots` + `pnpm playtest` (Playwright) | Screenshots per phase, console-error check, host 1920×1080 + 1280×720, phones 390×844 + 360×640                                   |
| Load                                                                  | `pnpm bots --count 150`                    | Server tick < 50 ms, memory stable                                                                                                |
| Content                                                               | `pnpm pack:validate` + `review-pack` skill | Every generated pack                                                                                                              |
| Human                                                                 | Checkpoints T0.7, T1.14, gates             | Fun, clarity, question quality                                                                                                    |

**Rule:** mode logic is written as pure functions (`state + input → new state + events`) so it can be tested without a server.
