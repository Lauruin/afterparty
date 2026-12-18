import { chmod, rm } from 'node:fs/promises'
import { join, relative } from 'node:path'
import { extractArchive, findFile } from './archive.ts'
import { DownloadError, downloadFile, partPath } from './download.ts'
import {
  LLAMA_CPP_REPO,
  LLAMA_CPP_TAG,
  llamaServerFile,
  releaseAsset,
  type Variant,
} from './llama-release.ts'
import type { ModelPreset } from './presets.ts'
import { hfFileUrl, type RemoteBases, resolveHfFiles, resolveReleaseAsset } from './remote.ts'
import type { Manifest, ModelStore } from './store.ts'

/** Progress of one install, folded into the task view by the manager. */
export type InstallStep =
  | { step: 'resolving' }
  | { step: 'downloading'; file: string; doneBytes: number; totalBytes: number }
  | { step: 'extracting' }

export type InstallContext = {
  store: ModelStore
  bases: RemoteBases
  fetch?: typeof fetch
  /** Free bytes where the models dir lives (null = unknown, the check is skipped). */
  freeBytes: () => Promise<number | null>
  signal: AbortSignal
  report: (s: InstallStep) => void
}

/** Kept free after a download (the OS and other programs need some disk too). */
export const DISK_MARGIN = 512 * 1024 ** 2

/** Bytes still to download, given what is on disk (finished files count fully). */
export function remainingBytes(files: { size: number; onDisk: number }[]): number {
  return files.reduce((n, f) => n + Math.max(0, f.size - Math.min(f.onDisk, f.size)), 0)
}

export function assertDiskSpace(free: number | null, needed: number) {
  if (free === null || needed === 0) return
  if (free < needed + DISK_MARGIN) {
    const gb = (n: number) => (n / 1024 ** 3).toFixed(1)
    throw new DownloadError(
      'disk',
      `not enough disk space: ${gb(needed)} GB needed (+0.5 GB reserve), ${gb(free)} GB free`,
    )
  }
}

/** The manifest is reused (same pinned revision on resume) unless the preset changed meanwhile. */
function manifestFits(m: Manifest | null, p: ModelPreset): m is Manifest {
  return (
    m !== null &&
    m.repo === p.repo &&
    (p.revision === null || m.revision === p.revision) &&
    m.files.gguf.name === p.gguf &&
    m.files.mmproj.name === p.mmproj
  )
}

/** GGUF + mmproj of a preset from Hugging Face: pinned revision, disk check, resume, sha256. */
export async function installModel(p: ModelPreset, ctx: InstallContext): Promise<void> {
  ctx.report({ step: 'resolving' })
  let manifest = ctx.store.manifest(p.id)
  if (!manifestFits(manifest, p)) {
    await rm(ctx.store.presetDir(p.id), { recursive: true, force: true })
    const r = await resolveHfFiles(p.repo, p.revision, [p.gguf, p.mmproj], {
      base: ctx.bases.hf,
      fetch: ctx.fetch,
      signal: ctx.signal,
    })
    const [gguf, mmproj] = r.files.map((f) => ({ name: f.name, size: f.size, sha256: f.sha256 }))
    if (!gguf || !mmproj) throw new DownloadError('resolve', 'unexpected file list')
    manifest = { presetId: p.id, repo: p.repo, revision: r.revision, files: { gguf, mmproj } }
    await ctx.store.writeManifest(manifest)
  }
  const m = manifest
  const files = [m.files.gguf, m.files.mmproj]
  const dir = ctx.store.presetDir(p.id)
  const total = files.reduce((n, f) => n + f.size, 0)
  const onDisk = ctx.store.downloadedBytes(p)
  assertDiskSpace(await ctx.freeBytes(), remainingBytes([{ size: total, onDisk }]))
  let before = 0
  for (const f of files) {
    const base = before
    ctx.report({ step: 'downloading', file: f.name, doneBytes: base, totalBytes: total })
    await downloadFile(
      {
        url: hfFileUrl(ctx.bases.hf, m.repo, m.revision, f.name),
        dest: join(dir, f.name),
        size: f.size,
        sha256: f.sha256,
      },
      {
        signal: ctx.signal,
        fetch: ctx.fetch,
        onProgress: (done) =>
          ctx.report({
            step: 'downloading',
            file: f.name,
            doneBytes: base + done,
            totalBytes: total,
          }),
      },
    )
    before += f.size
  }
}

/**
 * llama-server from the pinned llama.cpp release: asset for this platform and variant, digest
 * from the GitHub API, archive verified, extracted, then removed.
 */
export async function installRuntime(
  variant: Variant,
  platform: { platform: string; arch: string },
  ctx: InstallContext,
): Promise<string> {
  ctx.report({ step: 'resolving' })
  const asset = releaseAsset(platform.platform, platform.arch, variant)
  if (!asset) {
    throw new DownloadError(
      'resolve',
      `no ${variant} build for ${platform.platform}-${platform.arch}`,
    )
  }
  const remote = await resolveReleaseAsset(LLAMA_CPP_REPO, LLAMA_CPP_TAG, asset.name, {
    apiBase: ctx.bases.githubApi,
    downloadBase: ctx.bases.github,
    fetch: ctx.fetch,
    signal: ctx.signal,
  })
  const root = join(ctx.store.dir, 'llama.cpp')
  const archive = join(root, asset.name)
  // Archive plus the unpacked files (about three times the archive).
  assertDiskSpace(await ctx.freeBytes(), remote.size * 4)
  ctx.report({ step: 'downloading', file: asset.name, doneBytes: 0, totalBytes: remote.size })
  await downloadFile(
    { url: remote.url, dest: archive, size: remote.size, sha256: remote.sha256 },
    {
      signal: ctx.signal,
      fetch: ctx.fetch,
      headers: { 'user-agent': 'afterparty-local-ai' },
      onProgress: (done) =>
        ctx.report({
          step: 'downloading',
          file: asset.name,
          doneBytes: done,
          totalBytes: remote.size,
        }),
    },
  )
  ctx.signal.throwIfAborted()
  ctx.report({ step: 'extracting' })
  const dest = join(root, `${LLAMA_CPP_TAG}-${variant}`)
  await rm(dest, { recursive: true, force: true })
  try {
    await extractArchive(archive, asset.kind, dest)
  } catch (e) {
    await rm(dest, { recursive: true, force: true })
    await rm(archive, { force: true })
    throw new DownloadError('resolve', `the archive could not be unpacked: ${(e as Error).message}`)
  }
  const binary = await findFile(dest, llamaServerFile(platform.platform))
  await rm(archive, { force: true })
  await rm(partPath(archive), { force: true })
  if (!binary) {
    await rm(dest, { recursive: true, force: true })
    throw new DownloadError('resolve', 'llama-server was not found in the release archive')
  }
  if (platform.platform !== 'win32') await chmod(binary, 0o755)
  await ctx.store.updateSettings({
    runtime: { tag: LLAMA_CPP_TAG, variant, binary: relative(ctx.store.dir, binary) },
  })
  return binary
}
