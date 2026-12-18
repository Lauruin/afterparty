import { z } from 'zod'
import { DownloadError } from './download.ts'

/**
 * Where model files and the llama-server binary come from (D80). URLs are always built here
 * from fixed bases + preset/release data; responses only supply sizes, hashes and commits.
 */
export type RemoteBases = {
  /** Hugging Face (API and file downloads). */
  hf: string
  /** GitHub REST API (release metadata). */
  githubApi: string
  /** GitHub web (release asset downloads). */
  github: string
}

export const DEFAULT_BASES: RemoteBases = {
  hf: 'https://huggingface.co',
  githubApi: 'https://api.github.com',
  github: 'https://github.com',
}

export type RemoteFile = { name: string; url: string; size: number; sha256: string }

const USER_AGENT = 'afterparty-local-ai'
const TIMEOUT_MS = 20_000
const SHA256 = /^[0-9a-f]{64}$/

async function getJson(url: string, doFetch: typeof fetch, signal?: AbortSignal) {
  let res: Response
  try {
    res = await doFetch(url, {
      headers: { accept: 'application/json', 'user-agent': USER_AGENT },
      signal: signal
        ? AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)])
        : AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch (e) {
    if (signal?.aborted) throw e
    throw new DownloadError('network', `cannot reach ${new URL(url).host}`)
  }
  if (!res.ok) {
    await res.body?.cancel()
    throw new DownloadError('resolve', `${new URL(url).host} answered HTTP ${res.status}`)
  }
  return (await res.json()) as unknown
}

// ---- Hugging Face ------------------------------------------------------------------------------

/** Download URL of one file of a repo at a commit. */
export function hfFileUrl(base: string, repo: string, revision: string, name: string): string {
  return `${base}/${repo}/resolve/${revision}/${encodeURIComponent(name)}`
}

const hfRevisionSchema = z.object({ sha: z.string().regex(/^[0-9a-f]{40}$/) })
const hfTreeSchema = z.array(
  z.object({
    type: z.string(),
    path: z.string(),
    lfs: z.object({ oid: z.string(), size: z.number().int().nonnegative() }).optional(),
  }),
)

/**
 * Pins `revision` (or the current `main` commit) and reads size + sha256 (the LFS oid) of the
 * named files from the Hub's tree API.
 */
export async function resolveHfFiles(
  repo: string,
  revision: string | null,
  names: readonly string[],
  opts: { base: string; fetch?: typeof fetch; signal?: AbortSignal },
): Promise<{ revision: string; files: RemoteFile[] }> {
  const doFetch = opts.fetch ?? fetch
  let rev = revision
  if (!rev) {
    const r = hfRevisionSchema.safeParse(
      await getJson(`${opts.base}/api/models/${repo}/revision/main`, doFetch, opts.signal),
    )
    if (!r.success) throw new DownloadError('resolve', `unexpected answer from the Hub for ${repo}`)
    rev = r.data.sha
  }
  const tree = hfTreeSchema.safeParse(
    await getJson(`${opts.base}/api/models/${repo}/tree/${rev}`, doFetch, opts.signal),
  )
  if (!tree.success) throw new DownloadError('resolve', `unexpected file list for ${repo}`)
  const files = names.map((name) => {
    const entry = tree.data.find((e) => e.type === 'file' && e.path === name)
    const oid = entry?.lfs?.oid.toLowerCase()
    if (!entry?.lfs || !oid || !SHA256.test(oid)) {
      throw new DownloadError('resolve', `${name} is not in ${repo} at ${rev.slice(0, 8)}`)
    }
    return {
      name,
      url: hfFileUrl(opts.base, repo, rev, name),
      size: entry.lfs.size,
      sha256: oid,
    }
  })
  return { revision: rev, files }
}

// ---- llama.cpp release -------------------------------------------------------------------------

const releaseSchema = z.object({
  tag_name: z.string(),
  assets: z.array(
    z.object({
      name: z.string(),
      size: z.number().int().nonnegative(),
      digest: z.string().nullable().optional(),
    }),
  ),
})

/** One asset of the pinned llama.cpp release, with the sha256 digest GitHub reports for it. */
export async function resolveReleaseAsset(
  repo: string,
  tag: string,
  name: string,
  opts: { apiBase: string; downloadBase: string; fetch?: typeof fetch; signal?: AbortSignal },
): Promise<RemoteFile> {
  const doFetch = opts.fetch ?? fetch
  const r = releaseSchema.safeParse(
    await getJson(`${opts.apiBase}/repos/${repo}/releases/tags/${tag}`, doFetch, opts.signal),
  )
  if (!r.success) throw new DownloadError('resolve', `unexpected release data for ${tag}`)
  const asset = r.data.assets.find((a) => a.name === name)
  if (!asset) throw new DownloadError('resolve', `${name} is not in release ${tag}`)
  const sha = /^sha256:([0-9a-f]{64})$/i.exec(asset.digest ?? '')?.[1]
  if (!sha) throw new DownloadError('resolve', `release ${tag} has no sha256 digest for ${name}`)
  return {
    name,
    url: `${opts.downloadBase}/${repo}/releases/download/${tag}/${encodeURIComponent(name)}`,
    size: asset.size,
    sha256: sha.toLowerCase(),
  }
}
