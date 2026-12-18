---
type: object
cluster: pack
universe: live
status: verified
verified: 2026-12-16 (working tree, no commits yet)
entity: packages/pack-schema/src/ingest.ts
description: PDF/PPTX extraction: blocks with bboxes
---

# Ingest (ingest.json)

The deterministic extraction of a PDF: pages, text blocks with normalised bboxes, duplicates, deck palette.

## Why this shape

Slide modes need block positions (label, spot-the-mistake) and evidence quotes need verbatim text; both come from here, never from the AI.

## Shape

- `pages[].blocks[] = {id, text, bbox [x,y,w,h] 0..1, fontSize}`
- optional per page: `notes` (PPTX speaker notes, generator context only), `ocr: true` (blocks from OCR, `hasTextLayer` is then true)
- written by `pnpm ingest` (packages/ingest), never edited by hand; for a PPTX `sourceFile`/`pdfSha256` describe the PPTX

Citations: `packages/pack-schema/src/ingest.ts:29`, `packages/ingest/src/cli.ts:1`

## Connected to

- **owned-by:** [Pack](pack.md)
- **joins:** slide modes via `blockOf` / `slideInfo` (`packages/engine/src/slides.ts`)
- **looks-like-but-is-not:** `pack.json` slides (kind/include/title, written by the AI)

## If you change this

- **Hits:** label-it and spot-the-mistake block lookups, boss-battle boss slide choice, evidence-quote validation, deck accent colour (`pickAccent`).
- **Does not hit:** pop-quiz, fork-in-the-road (they only use `slideRefs[0]` for thumbnails).

## Surfaces

| Surface | Role |
|---|---|
| ingest CLI | writes |
| slide modes | read |

## See

- Source: `packages/ingest/src/ingest.ts`
