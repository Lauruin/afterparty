// PPTX to PDF through LibreOffice headless (T7.2).

import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { basename, delimiter, join } from 'node:path'
import { promisify } from 'node:util'
import { UserError } from './user-error.ts'

const run = promisify(execFile)

export const SOFFICE_INSTALL_HINT =
  'LibreOffice (soffice) was not found. Install it (Debian/Ubuntu: `sudo apt install libreoffice-impress`; ' +
  'macOS: `brew install --cask libreoffice`; Windows: https://www.libreoffice.org/) and make sure ' +
  '`soffice` is on PATH, or set SOFFICE_PATH to the executable. Alternatively export the deck to PDF yourself.'

export interface FindSofficeInput {
  env: Record<string, string | undefined>
  platform: NodeJS.Platform
  exists: (path: string) => boolean
}

/** SOFFICE_PATH wins (must exist); otherwise the first `soffice` on PATH. Null when none. */
export function findSoffice({ env, platform, exists }: FindSofficeInput): string | null {
  if (env.SOFFICE_PATH) return exists(env.SOFFICE_PATH) ? env.SOFFICE_PATH : null
  const names = platform === 'win32' ? ['soffice.exe', 'soffice.com'] : ['soffice']
  for (const dir of (env.PATH ?? '').split(delimiter)) {
    if (!dir) continue
    for (const name of names) {
      const candidate = join(dir, name)
      if (exists(candidate)) return candidate
    }
  }
  return null
}

export function locateSoffice(): string {
  const found = findSoffice({ env: process.env, platform: process.platform, exists: existsSync })
  if (found) return found
  const set = process.env.SOFFICE_PATH
  throw new UserError(
    set
      ? `SOFFICE_PATH points to a missing file: ${set}. ${SOFFICE_INSTALL_HINT}`
      : SOFFICE_INSTALL_HINT,
  )
}

/** Convert `pptxPath` into `outDir`; returns the PDF path. `profileDir` keeps parallel runs apart. */
export async function convertToPdf(
  pptxPath: string,
  outDir: string,
  signal?: AbortSignal,
): Promise<string> {
  const soffice = locateSoffice()
  const profile = `file://${join(outDir, 'lo-profile')}`
  await run(
    soffice,
    [
      `-env:UserInstallation=${profile}`,
      '--headless',
      '--convert-to',
      'pdf',
      '--outdir',
      outDir,
      pptxPath,
    ],
    { timeout: 240_000, ...(signal ? { signal } : {}) },
  )
  const pdf = join(outDir, `${basename(pptxPath).replace(/\.pptx$/i, '')}.pdf`)
  if (!existsSync(pdf)) throw new Error(`LibreOffice did not produce ${pdf}`)
  return pdf
}
