# apps/bots: headless players and host

One job: drive sessions without browsers. `pnpm bots --code ABCD --count 5 [--accuracy 0.7]` joins bots; `pnpm bots:host --pack <slug> [--modes a,b] [--time-scale 0.75]` creates a session, presses Begin and logs phases. `pnpm playtest [--pack s] [--bots 10] [--modes a,b] [--duration 3] [--out dir]` runs a whole session in headless Chromium (host 1920x1080, phones 390x844 / 360x640 / 390x844, bots), saves screenshots per phase and fails on console errors, a stuck phase or a missing session report.

## Inputs
- Key files: `src/cli.ts` (bots), `src/host.ts` (headless host), `src/playtest.ts` (browser harness; pure parts in `src/playtest-lib.ts`: options, `PhaseWatch` stuck detector, file names); behaviour per mode in `modes/<id>/src/bot.ts`, listed in `packages/registry/src/bots.ts`.

## Check
Browser: `PLAYTEST_CHROMIUM` or Playwright's Chromium. Run the bots and host against a local server: the host log reaches `final` with changing scores.
