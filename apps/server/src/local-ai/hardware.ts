import { execFile } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import { statfs } from 'node:fs/promises'
import { arch, cpus, freemem, platform, totalmem } from 'node:os'
import { dirname } from 'node:path'
import { PRESETS } from './presets.ts'

/** What the managed llama-server can use on this machine (D80). */
export type Accelerator = 'metal' | 'vulkan' | 'cpu'

export type Gpu = { vendor: 'nvidia' | 'apple' | 'other'; name: string; vramBytes: number | null }

export type Hardware = {
  platform: string
  arch: string
  cpu: { model: string; cores: number }
  ram: { totalBytes: number; freeBytes: number }
  disk: { freeBytes: number | null; totalBytes: number | null }
  gpus: Gpu[]
  accelerator: Accelerator
  recommendation: { presetId: string | null; budgetBytes: number }
}

/** Raw facts; the real one reads the OS, tests pass plain values. */
export type HardwareProbe = {
  platform: string
  arch: string
  cpuModel: string
  cores: number
  totalRam: number
  freeRam: number
  disk: { freeBytes: number; totalBytes: number } | null
  nvidiaSmi: string | null
  /** A Linux DRM render node exists (an integrated or other GPU that Vulkan may use). */
  renderNode: boolean
}

const MIB = 1024 ** 2
const GIB = 1024 ** 3
/** Left for the OS, the browser and Afterparty itself. */
export const RAM_HEADROOM = 2 * GIB

/** `nvidia-smi --query-gpu=name,memory.total --format=csv,noheader,nounits` → GPUs. */
export function parseNvidiaSmi(out: string): Gpu[] {
  return out
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const [name = '', mem = ''] = line.split(',').map((s) => s.trim())
      const mib = Number(mem)
      return {
        vendor: 'nvidia' as const,
        name: name.slice(0, 100),
        vramBytes: Number.isFinite(mib) && mib > 0 ? mib * MIB : null,
      }
    })
    .filter((g) => g.name !== '')
}

/** Apple Silicon → Metal; an NVIDIA or other GPU → the Vulkan build; else CPU. */
export function pickAccelerator(p: Pick<HardwareProbe, 'platform' | 'arch'>, gpus: Gpu[]) {
  if (p.platform === 'darwin') return p.arch === 'arm64' ? 'metal' : 'cpu'
  return gpus.length > 0 ? 'vulkan' : 'cpu'
}

/**
 * The best preset that fits: default first, then the low-RAM ones; the comparison preset is
 * never recommended. llama.cpp spills layers that do not fit the GPU into RAM, so the budget is
 * the larger of RAM minus headroom and the biggest GPU's VRAM.
 */
export function recommend(totalRam: number, gpus: Gpu[]): Hardware['recommendation'] {
  const vram = Math.max(0, ...gpus.map((g) => g.vramBytes ?? 0))
  const budgetBytes = Math.max(totalRam - RAM_HEADROOM, vram)
  const order = PRESETS.filter((p) => p.role !== 'compare')
  const fit = order.find((p) => p.ramBytes <= budgetBytes)
  return { presetId: fit?.id ?? null, budgetBytes }
}

export function describeHardware(p: HardwareProbe): Hardware {
  const gpus: Gpu[] = p.nvidiaSmi ? parseNvidiaSmi(p.nvidiaSmi) : []
  if (p.platform === 'darwin' && p.arch === 'arm64') {
    gpus.push({ vendor: 'apple', name: 'Apple Silicon (Metal)', vramBytes: null })
  } else if (gpus.length === 0 && p.renderNode) {
    gpus.push({ vendor: 'other', name: 'GPU (/dev/dri)', vramBytes: null })
  }
  return {
    platform: p.platform,
    arch: p.arch,
    cpu: { model: p.cpuModel, cores: p.cores },
    ram: { totalBytes: p.totalRam, freeBytes: p.freeRam },
    disk: { freeBytes: p.disk?.freeBytes ?? null, totalBytes: p.disk?.totalBytes ?? null },
    gpus,
    accelerator: pickAccelerator(p, gpus),
    recommendation: recommend(p.totalRam, gpus),
  }
}

/** The nearest existing directory (the models dir may not exist before the first download). */
function existingAncestor(path: string): string {
  let p = path
  while (!existsSync(p) && dirname(p) !== p) p = dirname(p)
  return p
}

export async function diskSpace(path: string) {
  try {
    const s = await statfs(existingAncestor(path))
    return { freeBytes: s.bavail * s.bsize, totalBytes: s.blocks * s.bsize }
  } catch {
    return null
  }
}

function nvidiaSmi(): Promise<string | null> {
  return new Promise((resolve) => {
    execFile(
      'nvidia-smi',
      ['--query-gpu=name,memory.total', '--format=csv,noheader,nounits'],
      { timeout: 3000, windowsHide: true },
      (err, stdout) => resolve(err ? null : stdout),
    )
  })
}

function hasRenderNode(): boolean {
  try {
    return readdirSync('/dev/dri').some((f) => f.startsWith('renderD'))
  } catch {
    return false
  }
}

/** Reads this machine (nvidia-smi only if it is installed; 3 s timeout). */
export async function probeHardware(modelsDir: string): Promise<HardwareProbe> {
  const list = cpus()
  return {
    platform: platform(),
    arch: arch(),
    cpuModel: (list[0]?.model ?? 'unknown').trim().slice(0, 100),
    cores: list.length,
    totalRam: totalmem(),
    freeRam: freemem(),
    disk: await diskSpace(modelsDir),
    nvidiaSmi: await nvidiaSmi(),
    renderNode: platform() === 'linux' && hasRenderNode(),
  }
}
