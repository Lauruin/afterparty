---
name: playtest
description: Run a simulated Afterparty session end to end (server, bot players, Playwright host and phone screenshots) and inspect the result. Use after implementing or changing a mode, UI or server flow, when a task's "Done when" mentions the playtest, or when the user asks to test or see the game running.
---

# playtest

Proves that a change works in the real app, not just in unit tests.

## Prerequisites

- `pnpm install` done; the T1.12 commands exist (`pnpm bots`, `pnpm playtest`). If not, say that T1.12 is not done and fall back to: `pnpm dev`, then open the routes manually with Playwright (step 4).
- Chromium: `pnpm exec playwright install chromium` (kept in the project with `PLAYWRIGHT_BROWSERS_PATH=.playwright-browsers`), or `PLAYTEST_CHROMIUM=/path/to/chromium` to use an existing binary. If the download is blocked by the devcontainer firewall, tell the user which host to add to `.devcontainer/extra-hosts.txt`.

## Standard run

```bash
pnpm playtest                                 # example pack, auto plan (3 min), 3 phones + 10 bots
pnpm playtest --modes fork-in-the-road        # manual plan with these modes (comma list)
pnpm playtest --pack <slug> --bots 40         # another pack, more bots
```
What it does (`apps/bots/src/playtest.ts`, T1.12): builds the web app into a temp dir and starts the server on a free port with a temp content dir holding a copy of the pack (`content/examples/<slug>/pack` or `content/packs/<slug>`), creates a session via `POST /api/sessions`, opens the host page at 1920×1080 and 3 phone contexts at 390×844 (one at 360×640), joins bots, plays through all phases (phones answer like bots), and saves `playtest-output/<timestamp>/<nn>-<round>-<mode>-<phase>-<view>.png` (first time each phase kind is seen; host and the two phone sizes). A read-only `remote` client watches the room state; the bots play the non-multiple-choice modes, the phones answer shape buttons. It fails on page console errors, uncaught exceptions, or a phase that does not advance within its duration + 5 s.

## Inspect

1. Open the screenshots with the Read tool. Check at least: lobby, each mode's answer and reveal phase (host + one phone), the final podium and the report.
2. Look for: cut-off or overlapping text, text below the font minimums, colour-only information, missing explanation or slide at reveal, broken layout at 1280×720 or 360×640, placeholder or untranslated keys (`mode.x.y` visible).
3. Read the server log for warnings (dropped messages, slow ticks > 50 ms).

## Manual exploration (when something looks off)

- `pnpm dev`, then a short Playwright script (or `npx playwright codegen` if a display is available) to reach the state; take screenshots of that state.
- Use `pnpm bots --code <CODE> --count <n> --accuracy 0.5` against a manually opened host.

## Load check (M1 Gate and for networking changes)

```bash
pnpm playtest --bots 150
```
Check the server log: tick duration p95 < 50 ms, no memory growth over 3 consecutive sessions.

## Report

Tell the user: what was run, pass/fail, the 2 to 4 most relevant screenshots (embed them with their absolute paths), and any issues found with file references. Do not claim success if screenshots were not inspected.
