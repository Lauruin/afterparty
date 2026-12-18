// The pack-schema index pulls in node:fs, so the browser keeps its own list (import.test.ts
// checks it against `ITEM_TYPES` of the schema).
export const ITEM_TYPES = [
  'mcq',
  'truefalse',
  'oddOneOut',
  'ordering',
  'matching',
  'term',
  'bluff',
  'misconception',
  'label',
  'spotError',
  'puzzle',
  'opinion',
] as const

/** Server limits of `POST /api/import`, mirrored here so the browser can say no before sending. */
export const IMPORT_LIMITS = {
  maxFiles: 60,
  maxFileBytes: 3 * 1024 * 1024,
  maxJsonBytes: 6 * 1024 * 1024,
  maxZipBytes: 12 * 1024 * 1024,
  maxNotesChars: 2000,
} as const

export type Issue = { code: string; message: string; file?: string; itemId?: string }

export type ImportResult = {
  ok: boolean
  committed: boolean
  errors: Issue[]
  warnings: Issue[]
  stats: unknown
  accepted: string[]
  ignored: string[]
}

/** What a picked file is for. `combined` = any other .json (one file with pack and items). */
export type FileRole = 'pack' | 'items' | 'combined' | 'zip' | 'ignored'

/** The minimum of a `File` this module needs (a folder pick also has `webkitRelativePath`). */
export type PickedFile = { name: string; size: number; webkitRelativePath?: string }

export type ClassifiedFile<F extends PickedFile = PickedFile> = {
  file: F
  /** Position in the selection (a stable list key). */
  index: number
  role: FileRole
  /** The name sent to the server: `pack.json`, `items/<type>.json` or the plain file name. */
  sendName: string
}

const NOT_PACK_FILES = new Set(['ingest.json', 'overrides.json', 'package.json', 'tsconfig.json'])

export function classifyFile<F extends PickedFile>(file: F, index = 0): ClassifiedFile<F> {
  const path = (file.webkitRelativePath || file.name).replaceAll('\\', '/')
  const parts = path.split('/').filter(Boolean)
  const base = parts[parts.length - 1] ?? file.name
  const lower = base.toLowerCase()
  const ignored = { file, index, role: 'ignored', sendName: base } as const
  // Folder picks bring ingest.json, slides/ and notes along: those are not part of the result.
  if (parts.slice(0, -1).some((p) => p.toLowerCase() === 'slides')) return ignored
  if (lower.endsWith('.zip')) return { file, index, role: 'zip', sendName: base }
  if (!lower.endsWith('.json') || NOT_PACK_FILES.has(lower) || base.startsWith('.')) return ignored
  if (lower === 'pack.json') return { file, index, role: 'pack', sendName: 'pack.json' }
  const type = lower.slice(0, -'.json'.length)
  const type0 = ITEM_TYPES.find((it) => it.toLowerCase() === type)
  if (type0) {
    return { file, index, role: 'items', sendName: `items/${type0}.json` }
  }
  return { file, index, role: 'combined', sendName: base }
}

export type ImportProblem =
  | { code: 'noFiles' }
  | { code: 'tooManyFiles'; max: number }
  | { code: 'fileTooBig'; name: string; maxMb: number }
  | { code: 'totalTooBig'; maxMb: number }
  | { code: 'zipTooBig'; maxMb: number }
  | { code: 'zipMixed' }
  | { code: 'multiZip' }

export type ImportPlan<F extends PickedFile = PickedFile> = {
  mode: 'json' | 'zip' | null
  accepted: ClassifiedFile<F>[]
  ignored: ClassifiedFile<F>[]
  problem: ImportProblem | null
}

const mb = (bytes: number) => Math.round(bytes / (1024 * 1024))

/** Splits a selection into what is sent and what is skipped, and checks the server limits. */
export function planImport<F extends PickedFile>(files: readonly F[]): ImportPlan<F> {
  const all = files.map((f, i) => classifyFile(f, i))
  const ignored = all.filter((c) => c.role === 'ignored')
  const accepted = all.filter((c) => c.role !== 'ignored')
  const plan = (mode: ImportPlan<F>['mode'], problem: ImportProblem | null): ImportPlan<F> => ({
    mode,
    accepted,
    ignored,
    problem,
  })
  if (accepted.length === 0) return plan(null, { code: 'noFiles' })
  const zips = accepted.filter((c) => c.role === 'zip')
  if (zips.length > 1) return plan(null, { code: 'multiZip' })
  if (zips.length === 1) {
    if (accepted.length > 1) return plan(null, { code: 'zipMixed' })
    const zip = zips[0]
    if (zip && zip.file.size > IMPORT_LIMITS.maxZipBytes) {
      return plan('zip', { code: 'zipTooBig', maxMb: mb(IMPORT_LIMITS.maxZipBytes) })
    }
    return plan('zip', null)
  }
  if (accepted.length > IMPORT_LIMITS.maxFiles) {
    return plan('json', { code: 'tooManyFiles', max: IMPORT_LIMITS.maxFiles })
  }
  const big = accepted.find((c) => c.file.size > IMPORT_LIMITS.maxFileBytes)
  if (big) {
    return plan('json', {
      code: 'fileTooBig',
      name: big.sendName,
      maxMb: mb(IMPORT_LIMITS.maxFileBytes),
    })
  }
  const total = accepted.reduce((n, c) => n + c.file.size, 0)
  if (total > IMPORT_LIMITS.maxJsonBytes) {
    return plan('json', { code: 'totalTooBig', maxMb: mb(IMPORT_LIMITS.maxJsonBytes) })
  }
  return plan('json', null)
}

export function importUrl(slug: string, replace: boolean): string {
  const q = new URLSearchParams({ slug, commit: '1', replace: replace ? '1' : '0' })
  return `/api/import?${q}`
}

/** The JSON request body: every accepted file as `{name, text}`. Later files win on equal names. */
export async function readJsonBody(
  accepted: readonly ClassifiedFile<PickedFile & { text(): Promise<string> }>[],
): Promise<string> {
  const byName = new Map<string, string>()
  for (const c of accepted) byName.set(c.sendName, await c.file.text())
  return JSON.stringify({ files: [...byName].map(([name, text]) => ({ name, text })) })
}

/** The agent prompt as copied: the server's base prompt plus the presenter's notes, if any. */
export function composeAgentPrompt(base: string, notes: string): string {
  const extra = notes.trim().slice(0, IMPORT_LIMITS.maxNotesChars)
  if (!extra) return base
  return `${base.trimEnd()}\n\n## Extra notes from the presenter\n\n${extra}\n`
}

export const MAX_SHOWN_ISSUES = 40

export type IssueGroup = { file: string | null; issues: Issue[] }

/** Groups issues by file (file-less ones first), showing at most `limit` in total. */
export function groupIssues(
  issues: readonly Issue[],
  limit = MAX_SHOWN_ISSUES,
): { groups: IssueGroup[]; hidden: number } {
  const shown = issues.slice(0, limit)
  const groups: IssueGroup[] = []
  for (const issue of shown) {
    const file = issue.file ?? null
    let g = groups.find((x) => x.file === file)
    if (!g) {
      g = { file, issues: [] }
      groups.push(g)
    }
    g.issues.push(issue)
  }
  groups.sort((a, b) => (a.file === null ? -1 : b.file === null ? 1 : 0))
  return { groups, hidden: issues.length - shown.length }
}

/** A fix request the presenter can paste back to the agent. Always lists every issue. */
export function issuesToAgentText(issues: readonly Issue[], slug: string): string {
  const lines = issues.map((i) => {
    const where = [i.file, i.itemId].filter(Boolean).join(' / ')
    return `- ${where ? `[${where}] ` : ''}${i.code}: ${i.message}`
  })
  return [
    `Afterparty rejected the pack "${slug}" you wrote. Please fix these problems:`,
    '',
    ...lines,
    '',
    'Fix only what is listed and keep everything else unchanged.',
    'Then send me ALL the files again (pack.json and every items/<type>.json), not just the changed ones.',
    '',
  ].join('\n')
}

export type ImportCount = { type: string; count: number }

/** Items per type from the validator stats; anything unexpected gives an empty list. */
export function importCounts(stats: unknown): { total: number | null; perType: ImportCount[] } {
  if (typeof stats !== 'object' || stats === null) return { total: null, perType: [] }
  const s = stats as Record<string, unknown>
  const total = typeof s.itemCount === 'number' ? s.itemCount : null
  const per = s.perType
  const perType: ImportCount[] = []
  if (typeof per === 'object' && per !== null) {
    const rec = per as Record<string, unknown>
    for (const type of ITEM_TYPES) {
      const n = rec[type]
      if (typeof n === 'number' && n > 0) perType.push({ type, count: n })
    }
  }
  return { total, perType }
}
