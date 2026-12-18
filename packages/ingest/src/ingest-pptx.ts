import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  checkExisting,
  type IngestOptions,
  type IngestResult,
  ingestPdf,
  sha256,
} from './ingest.ts'
import { extractPptxNotes } from './pptx-notes.ts'
import { convertToPdf, locateSoffice } from './soffice.ts'

export type PptxIngestOptions = Omit<IngestOptions, 'pdfPath' | 'source' | 'notes'> & {
  pptxPath: string
}

/** PPTX: LibreOffice renders the PDF, the PPTX XML supplies the speaker notes. */
export async function ingestPptx(opts: PptxIngestOptions): Promise<IngestResult> {
  const { pptxPath, ...rest } = opts
  const bytes = await readFile(pptxPath)
  const existing = await checkExisting(opts.outDir, sha256(bytes), opts.force)
  if (existing) return existing
  locateSoffice() // fail early, with install instructions, before reading anything else
  const notes = extractPptxNotes(bytes)

  const tmp = await mkdtemp(join(tmpdir(), 'afterparty-pptx-'))
  try {
    opts.log?.('converting with LibreOffice ...')
    const pdfPath = await convertToPdf(pptxPath, tmp, opts.signal)
    return await ingestPdf({ ...rest, pdfPath, source: { path: pptxPath }, notes })
  } finally {
    await rm(tmp, { recursive: true, force: true })
  }
}
