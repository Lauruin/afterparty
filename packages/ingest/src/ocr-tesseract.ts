// tesseract.js binding for the OCR fallback. Language data is cached in a local directory and
// only ever downloaded by `pnpm ingest`, never while a game runs.

import { mkdir } from 'node:fs/promises'
import { createWorker, type Page } from 'tesseract.js'
import type { OcrParagraph, Recognizer } from './ocr.ts'

export const OCR_LANGS = ['eng', 'deu']
/** Env var that overrides the language-data directory (flag `--ocr-dir` wins). */
export const OCR_DIR_ENV = 'AFTERPARTY_OCR_DIR'

/** createWorker never settles when the language data cannot be fetched, so give up after this. */
export const OCR_START_TIMEOUT_MS = 120_000

/** Reject with `message` when `work` has not settled after `ms`, or with the abort reason. */
export async function withTimeout<T>(
  work: Promise<T>,
  ms: number,
  message: string,
  signal?: AbortSignal,
): Promise<T> {
  signal?.throwIfAborted()
  let timer: NodeJS.Timeout | undefined
  let onAbort: (() => void) | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms)
    onAbort = () => reject(signal?.reason)
    signal?.addEventListener('abort', onAbort, { once: true })
  })
  try {
    return await Promise.race([work, timeout])
  } finally {
    clearTimeout(timer)
    if (onAbort) signal?.removeEventListener('abort', onAbort)
  }
}

export interface OcrSession {
  recognize: Recognizer
  close: () => Promise<void>
}

/** tesseract.js page result to the recogniser-independent paragraph shape. */
export function pageToParagraphs(page: Pick<Page, 'blocks'>): OcrParagraph[] {
  return (page.blocks ?? []).flatMap((b) =>
    b.paragraphs.map((p) => ({
      lines: p.lines.map((l) => ({ text: l.text, confidence: l.confidence, bbox: l.bbox })),
    })),
  )
}

/** Start one worker (eng+deu); language data comes from, or is downloaded once into, `cacheDir`. */
export async function startTesseract(
  cacheDir: string,
  timeoutMs = OCR_START_TIMEOUT_MS,
  signal?: AbortSignal,
): Promise<OcrSession> {
  await mkdir(cacheDir, { recursive: true })
  const starting = createWorker(OCR_LANGS, 1, {
    cachePath: cacheDir,
    // Without a handler tesseract.js rethrows worker errors outside the promise and kills the process.
    // The same error also rejects the pending call, which is where it is handled.
    errorHandler: () => {},
  })
  let worker: Awaited<typeof starting>
  try {
    worker = await withTimeout(
      starting,
      timeoutMs,
      `OCR language data (${OCR_LANGS.join('+')}) could not be loaded into ${cacheDir} within ${timeoutMs / 1000} s: no network for the one-time download? Copy the .traineddata files there or use --ocr off.`,
      signal,
    )
  } catch (e) {
    // Given up (timeout or cancel): stop the worker should it still start later.
    void starting.then((w) => w.terminate()).catch(() => {})
    throw e
  }
  return {
    recognize: async (png) =>
      pageToParagraphs((await worker.recognize(png, {}, { blocks: true })).data),
    close: async () => {
      await worker.terminate()
    },
  }
}
