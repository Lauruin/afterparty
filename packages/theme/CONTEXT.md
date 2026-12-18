# packages/theme: look and feel contract

One job: tokens and themes (`src/themes/`, T7.17), rough.js/crisp sketch components, stick figures, slide helpers, Phaser stage, sounds. [README.md](README.md). Playground: `/dev/theme`.

## Inputs
- Reference: [../../docs/art-direction.md](../../docs/art-direction.md)
- Map card: [../../map/objects/web/theme.md](../../map/objects/web/theme.md)
- Entry points: `.` (`src/index.ts`, React, no Phaser), `./phaser` (host only), `./sound` (host only), `./global.css`

## Process
Components take strings as props (no i18n inside). New third-party assets only via the add-asset playbook. Sounds: `pnpm --filter @afterparty/theme make-sfx`.

## Check
`pnpm check`; look at `/dev/theme` at 1280×720.
