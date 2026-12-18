# @afterparty/ingest

CLI: PDF → `content/packs/<slug>/ingest.json` + slide images (unpdf/pdf.js + @napi-rs/canvas + sharp). Deterministic, no AI.
Spec: [docs/pack-format.md](../../docs/pack-format.md) §2. Built in M0 (T0.3).

PPTX input needs LibreOffice (`soffice` on PATH or `SOFFICE_PATH`). OCR (`--ocr`) caches tesseract language data in `.cache/tesseract` (`--ocr-dir` or `AFTERPARTY_OCR_DIR`). See docs/pack-format.md §2.0.
