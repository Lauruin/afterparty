# Dependency license audit (T7.9)

Run on 2026-12-17 with `pnpm licenses list -r --json` (all workspace packages) and `-r --prod --json` (production dependencies, i.e. what the Docker image runs). Repeat before each release; the rule is in [docs/agent-rules.md](../docs/agent-rules.md) rule 7: permissive licenses only, **no GPL/AGPL**.

## Production dependencies (208 packages incl. transitive)

| License | Packages | Verdict |
|---|---|---|
| MIT | 181 | ok |
| Apache-2.0 / Apache-2 | 10 (`sharp`, `tesseract.js`, `tesseract.js-core`, `playwright-core`, `detect-libc`, `idb-keyval`, `wasm-feature-detect`, `tslib`, `@pm2/io`, `@img/sharp-linux-x64`) | ok |
| ISC | 9 | ok |
| BSD-3-Clause | 3 (`ieee754`, `jpeg-js`, `qs`) | ok |
| BSD-2-Clause | 2 | ok |
| MIT AND Zlib | 1 (`pako`) | ok |
| 0BSD | 1 (`tslib`) | ok |
| **LGPL-3.0-or-later** | 1: `@img/sharp-libvips-linux-x64` | **flag, see below** |

No GPL, AGPL, SSPL or unlicensed package in the production tree. `playwright-core` is a production-tree entry only because the `@afterparty/bots` dev tool (`pnpm playtest`) depends on it; the server image does not start it.

### The one LGPL item

`@img/sharp-libvips-linux-x64` is the prebuilt libvips shared library that `sharp` (image processing in `packages/ingest`) loads at run time. It is a separate, dynamically linked binary that we neither modify nor bundle into our own code, which is the standard LGPL-compatible way to use it. Obligations when distributing the Docker image: keep the notice (it ships inside the npm package), do not prevent replacing the library (true: it is an ordinary file in `node_modules`). Alternative if this is unwanted: drop `sharp` for a JS-only image library (slower) or Jimp-style code. Decision for the maintainer; no action needed for the Apache-2.0 license of this repo.

## Development-only dependencies

Additional packages seen only in the full tree: MPL-2.0 `lightningcss` (Vite CSS tooling, build time only, unmodified), `@biomejs/*` (MIT OR Apache-2.0). Weak copyleft in a build tool does not affect the license of the built output.

## Assets

Only the Patrick Hand font (SIL OFL-1.1, license file shipped) and self-generated sound effects (Apache-2.0); see [assets/CREDITS.md](../assets/CREDITS.md).

## Own packages

All 23 `package.json` files declare `"license": "Apache-2.0"`; copyright holder in [NOTICE](../NOTICE) is "The Afterparty authors" (placeholder, to be confirmed by the owner).
