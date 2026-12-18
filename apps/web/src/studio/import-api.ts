import { call } from './generation-api.ts'
import {
  type ImportPlan,
  type ImportResult,
  importUrl,
  type PickedFile,
  readJsonBody,
} from './import.ts'

export type ImportDeck = { slug: string; sourceFile: string; pageCount: number; hasPack: boolean }

export async function fetchImportDecks(): Promise<ImportDeck[]> {
  return (await call<{ decks: ImportDeck[] }>('/api/import/decks')).decks
}

export async function fetchAgentPrompt(slug: string | null): Promise<string> {
  const q = slug ? `?slug=${encodeURIComponent(slug)}` : ''
  return (await call<{ prompt: string; guideVersion: number }>(`/api/import/prompt${q}`)).prompt
}

export const bundleUrl = (slug: string) => `/api/import/bundle/${encodeURIComponent(slug)}`

/** Sends the picked files; the server validates them against the deck and (with commit) saves. */
export async function submitImport(
  slug: string,
  plan: ImportPlan<File>,
  replace: boolean,
): Promise<ImportResult> {
  const url = importUrl(slug, replace)
  if (plan.mode === 'zip') {
    const zip = plan.accepted[0]?.file
    if (!zip) throw new Error('no file')
    return call<ImportResult>(url, {
      method: 'POST',
      headers: { 'content-type': 'application/zip' },
      body: zip,
    })
  }
  const accepted = plan.accepted as ImportPlan<PickedFile & File>['accepted']
  return call<ImportResult>(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: await readJsonBody(accepted),
  })
}
