# packages/ingest: PDF/PPTX → ingest.json contract

One job: deterministic deck ingest (`pnpm ingest <pdf|pptx> --slug s [--ocr auto|off|force]`). [README.md](README.md).

Modules: `ingest.ts` (PDF pipeline), `ingest-pptx.ts` + `soffice.ts` (LibreOffice conversion) + `pptx-notes.ts` (speaker notes), `ocr.ts` (pure OCR-to-block mapping) + `ocr-tesseract.ts` (tesseract.js binding, language data cache).

## Inputs
- Reference: [../../docs/pack-format.md](../../docs/pack-format.md) §2
- Map card: [../../map/processes/content-pipeline.md](../../map/processes/content-pipeline.md)

## Check
`pnpm --filter @afterparty/ingest test` (OCR and notes are tested with a mock recogniser and a generated zip; real OCR and LibreOffice need network / an install and are not in CI); for block changes run with `--debug` and look at `slides/NNN.debug.png`.
