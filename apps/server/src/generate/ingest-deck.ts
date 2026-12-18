import { join } from 'node:path'
import { REPO_ROOT } from '../config.ts'
import { JobFailed } from './errors.ts'
import { rememberOcrFailure } from './ocr-start.ts'
import type { IngestFn } from './runners.ts'

type OcrSession = Awaited<ReturnType<typeof import('@afterparty/ingest')['startTesseract']>>
/** The OCR start, shared by all uploads of this server process. */
let startOcr: ((signal?: AbortSignal) => Promise<OcrSession>) | null = null

/**
 * The real ingest (`@afterparty/ingest`, same options as `pnpm ingest`: OCR auto, PPTX through
 * LibreOffice). Loaded on first use, so the game server does not load PDF.js, sharp and canvas
 * at startup.
 */
export const ingestDeck: IngestFn = async ({ file, kind, outDir, signal, log }) => {
  const ingest = await import('@afterparty/ingest')
  const ocrDir = process.env[ingest.OCR_DIR_ENV] || join(REPO_ROOT, '.cache', 'tesseract')
  // One per server: after a failed start (no network), later uploads skip OCR at once (D90).
  startOcr ??= rememberOcrFailure((sig?: AbortSignal) =>
    ingest.startTesseract(ocrDir, undefined, sig),
  )
  const common = {
    outDir,
    ocr: 'auto' as const,
    // Cancel stops between slides and also during the OCR start (up to 120 s without network).
    startOcr,
    signal,
    force: true,
    log,
  }
  try {
    const r =
      kind === 'pptx'
        ? await ingest.ingestPptx({ ...common, pptxPath: file })
        : await ingest.ingestPdf({ ...common, pdfPath: file })
    if (r.status === 'skipped') throw new JobFailed({ code: 'input', message: r.reason })
    return { pageCount: r.ingest.pageCount, sourceFile: r.ingest.sourceFile, warnings: r.warnings }
  } catch (e) {
    if (e instanceof JobFailed || signal.aborted) throw e
    // Ingest errors carry no secrets; a broken file is the user's problem to fix, not a crash.
    const detail = e instanceof Error ? e.message : String(e)
    const message =
      e instanceof ingest.UserError ? detail : `could not read the deck (${detail.slice(0, 200)})`
    throw new JobFailed({ code: 'input', message })
  }
}
