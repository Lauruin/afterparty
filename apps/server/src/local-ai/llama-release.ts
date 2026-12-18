import type { Accelerator } from './hardware.ts'

/** llama.cpp (MIT) release the manager downloads (D77, D80); bump deliberately and re-test. */
export const LLAMA_CPP_REPO = 'ggml-org/llama.cpp'
export const LLAMA_CPP_TAG = 'b13414'

/**
 * Prebuilt builds we offer. CUDA builds are left out: they need a separate CUDA runtime
 * download of 400–600 MB; the Vulkan build runs on NVIDIA, AMD and Intel GPUs without it.
 */
export type Variant = Accelerator

export const VARIANTS: readonly Variant[] = ['cpu', 'vulkan', 'metal']

export type ReleaseAsset = { name: string; kind: 'tar.gz' | 'zip' }

/** Asset name suffix per platform/arch/variant, as published in the release (checked 2026-12-17). */
const SUFFIX: Record<string, Partial<Record<Variant, string>>> = {
  'linux-x64': { cpu: 'ubuntu-x64.tar.gz', vulkan: 'ubuntu-vulkan-x64.tar.gz' },
  'linux-arm64': { cpu: 'ubuntu-arm64.tar.gz', vulkan: 'ubuntu-vulkan-arm64.tar.gz' },
  'darwin-arm64': { metal: 'macos-arm64.tar.gz' },
  'win32-x64': { cpu: 'win-cpu-x64.zip', vulkan: 'win-vulkan-x64.zip' },
  'win32-arm64': { cpu: 'win-cpu-arm64.zip', vulkan: 'win-vulkan-arm64.zip' },
}

/** Variants this machine can download (empty: use a llama-server on PATH / LLAMA_SERVER_PATH). */
export function variantsFor(platform: string, arch: string): Variant[] {
  const row = SUFFIX[`${platform}-${arch}`] ?? {}
  return VARIANTS.filter((v) => row[v] !== undefined)
}

/** The variant to preselect: the detected accelerator if offered, else the first offered one. */
export function recommendedVariant(
  platform: string,
  arch: string,
  accelerator: Accelerator,
): Variant | null {
  const offered = variantsFor(platform, arch)
  return offered.includes(accelerator) ? accelerator : (offered[0] ?? null)
}

export function releaseAsset(
  platform: string,
  arch: string,
  variant: Variant,
  tag: string = LLAMA_CPP_TAG,
): ReleaseAsset | null {
  const suffix = SUFFIX[`${platform}-${arch}`]?.[variant]
  if (!suffix) return null
  return { name: `llama-${tag}-bin-${suffix}`, kind: suffix.endsWith('.zip') ? 'zip' : 'tar.gz' }
}

export const llamaServerFile = (platform: string) =>
  platform === 'win32' ? 'llama-server.exe' : 'llama-server'
