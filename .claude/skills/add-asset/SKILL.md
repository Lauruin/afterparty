---
name: add-asset
description: Add a third-party font, image, illustration, icon or sound to Afterparty with license verification and credits. Use whenever any asset not created in this repo is downloaded or bundled, or when the user asks to add art, fonts or sounds.
---

# add-asset

The project will be open source. One asset with a bad license can block the release, so every asset goes through this procedure.

## Allowed licenses

| License                                                                                                            | OK?          | Obligation                                                                                                                                                    |
| ------------------------------------------------------------------------------------------------------------------ | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CC0 / Public Domain                                                                                                | yes          | none (credit anyway)                                                                                                                                          |
| CC-BY 3.0 / 4.0                                                                                                    | yes          | attribution in CREDITS.md and on the in-app credits screen                                                                                                    |
| SIL OFL-1.1 (fonts)                                                                                                | yes          | ship the OFL text next to the font; don't sell the font alone; respect Reserved Font Names (a subset or modification must be renamed if the name is reserved) |
| MIT / Apache-2.0 / BSD (e.g. icon sets in npm packages)                                                            | yes          | keep the license text                                                                                                                                         |
| CC-BY-SA                                                                                                           | ask the user | share-alike may affect derived assets                                                                                                                         |
| NC (non-commercial), ND (no derivatives), "free for personal use", "royalty free" without a clear license, unknown | **no**       |                                                                                                                                                               |

## Procedure

1. **Find the original source** (the author's own page or repository, not a re-upload or aggregator). Re-upload sites often have wrong license info.
2. **Verify the license on the original source** and save the license text. Write down the URL and the date.
3. **Download** into `assets/third-party/<source-slug>/` (e.g. `assets/third-party/open-peeps/`) and put the license text next to it as `LICENSE` or `OFL.txt`. Keep only the files we actually use.
4. **Optimise:** SVG through svgo (keep the `viewBox`); PNG/JPG → WebP via sharp (quality 85), keeping the original size unless it's larger than needed; fonts → WOFF2 and subset to Latin + Latin Extended (if the font has a Reserved Font Name, subsetting counts as a modification: check the RFN first).
5. **Add a row to `assets/CREDITS.md`:** asset, files, author, source URL, license, date, modifications.
6. **Register** the asset in the theme manifest (`packages/theme/src/manifest.ts`) under a semantic name (e.g. `illustration.lobbyCrowd`, `font.heading`, `sfx.correct`), never by file path in components.
7. **Style check** against `docs/art-direction.md` §3: ink colour, stroke weight, no gradients. Restyle if needed (record it under modifications).

## Fonts specifics

- Bundle fonts locally (no Google Fonts CDN), for privacy and offline use.
- Check glyph coverage for the UI languages (at least Latin Extended: ä ö ü ß é ñ ø å ł).
- Excalifont: OFL-1.1 per the Excalidraw site, but the font files carry no license entries. Ship `OFL.txt` plus the source URL `https://plus.excalidraw.com/excalifont`.

## Report

Tell the user which asset was added, its license, and any obligations (e.g. attribution needed).
