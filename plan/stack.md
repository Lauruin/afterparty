# Tech stack

Every dependency with version and license. New dependency → add a row here. Part of the plan ([CONTEXT.md](CONTEXT.md)); section numbers (§) are kept from the former single PLAN.md.

## 5. Tech stack (versions as of planning, 2026-12-15)

Use these unless a task says otherwise. Adding a dependency requires checking its license and adding a row here.

| Purpose                    | Package                                   | Version                                                  | License        | Where                                      |
| -------------------------- | ----------------------------------------- | -------------------------------------------------------- | -------------- | ------------------------------------------ |
| Package manager / monorepo | pnpm workspaces                           | 12.x                                                     | MIT            | root                                       |
| Language                   | typescript                                | 7.x (if a tool breaks with 7, pin latest 6.x and log it) | Apache-2.0     | all                                        |
| Lint and format            | @biomejs/biome                            | 2.x                                                      | MIT/Apache-2.0 | root                                       |
| Unit tests                 | vitest                                    | 5.x                                                      | MIT            | all                                        |
| E2E and screenshots        | @playwright/test, playwright-core         | 1.66+                                                    | Apache-2.0     | tools, `apps/bots` (`pnpm playtest`)       |
| Schemas and validation     | zod                                       | 4.x (use `z.toJSONSchema`)                               | MIT            | `packages/pack-schema`, server             |
| Realtime server            | colyseus, @colyseus/schema                | 0.18.x / 5.x                                             | MIT            | `apps/server`                              |
| Realtime client            | @colyseus/sdk (NOT the old `colyseus.js`) | 0.18.x                                                   | MIT            | `apps/web`                                 |
| Server tests               | @colyseus/testing                         | 0.18.x                                                   | MIT            | `apps/server`                              |
| Web build                  | vite                                      | 8.x                                                      | MIT            | `apps/web`                                 |
| UI                         | react, react-dom                          | 19.x                                                     | MIT            | `apps/web`                                 |
| Routing                    | react-router                              | 8.x                                                      | MIT            | `apps/web`                                 |
| Client state               | zustand                                   | 5.x                                                      | MIT            | `apps/web`                                 |
| UI animation               | motion                                    | 15.x                                                     | MIT            | `apps/web`                                 |
| Game scenes (host only)    | phaser                                    | 4.x                                                      | MIT            | `apps/web` (lazy-loaded on `/host`)        |
| Sketchy rendering          | roughjs                                   | 4.6.x                                                    | MIT            | `packages/theme`                           |
| Freehand strokes           | perfect-freehand                          | 1.2.x                                                    | MIT            | `packages/theme`, Sketch It                |
| QR codes                   | uqr                                       | 0.1.x                                                    | MIT            | `apps/web` (lobby)                         |
| PDF parsing and rendering  | unpdf (bundles pdf.js) + @napi-rs/canvas  | 3.x / 1.x                                                | MIT / MIT      | `packages/ingest`                          |
| Image processing           | sharp                                     | 0.35.x                                                   | Apache-2.0     | `packages/ingest`                          |
| Palette extraction         | node-vibrant                              | 4.x                                                      | MIT            | `packages/ingest` (adaptive accent colour) |
| Fuzzy matching             | fastest-levenshtein                       | 1.x                                                      | MIT            | `packages/engine`                          |
| Profanity filter           | obscenity                                 | 0.4.x                                                    | MIT            | `packages/engine`                          |
| i18n                       | i18next, react-i18next                    | 27.x / 18.x                                              | MIT            | `apps/web`                                 |
| Audio                      | howler                                    | 2.2.x                                                    | MIT            | `apps/web`                                 |
| OCR (optional, M7)         | tesseract.js                              | 7.x                                                      | Apache-2.0     | `packages/ingest`                          |
| Zip reading (PPTX notes)   | fflate                                    | 0.8.x                                                    | MIT            | `packages/ingest`, `apps/server` (llama-server .zip, T7.10) |
| Claude API (M7)            | none: own fetch client (D77, D79)          | -                                                        | -              | `packages/generator`                       |
| Local model runtime (M7)   | llama.cpp `llama-server` (prebuilt release binary, downloaded at runtime, not an npm dependency; D77, D80) | release `b13414` | MIT | `apps/server/src/local-ai` (child process) |

**Deliberately NOT used:** MuPDF / mupdf.js (AGPL, would force our license), Socket.IO (Colyseus already covers rooms and reconnection), Redux (zustand is enough), any UI kit (our own sketch components).
