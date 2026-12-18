import { describe, expect, it } from 'vitest'
import {
  describeHardware,
  type HardwareProbe,
  parseNvidiaSmi,
  pickAccelerator,
  RAM_HEADROOM,
  recommend,
} from './hardware.ts'

const GB = 1024 ** 3

const probe = (p: Partial<HardwareProbe> = {}): HardwareProbe => ({
  platform: 'linux',
  arch: 'x64',
  cpuModel: 'Test CPU',
  cores: 8,
  totalRam: 16 * GB,
  freeRam: 9 * GB,
  disk: { freeBytes: 100 * GB, totalBytes: 500 * GB },
  nvidiaSmi: null,
  renderNode: false,
  ...p,
})

describe('parseNvidiaSmi', () => {
  it('reads name and VRAM per line', () => {
    expect(parseNvidiaSmi('NVIDIA GeForce RTX 3060, 12288\nTesla T4, [N/A]\n\n')).toEqual([
      { vendor: 'nvidia', name: 'NVIDIA GeForce RTX 3060', vramBytes: 12 * GB },
      { vendor: 'nvidia', name: 'Tesla T4', vramBytes: null },
    ])
    expect(parseNvidiaSmi('')).toEqual([])
  })
})

describe('recommend', () => {
  it('picks the default preset when it fits, else a low-RAM one, else none', () => {
    expect(recommend(16 * GB, []).presetId).toBe('qwen3-vl-8b')
    expect(recommend(8 * GB, []).presetId).toBe('qwen3-vl-4b')
    expect(recommend(4 * GB, []).presetId).toBeNull()
    expect(recommend(8 * GB, []).budgetBytes).toBe(8 * GB - RAM_HEADROOM)
  })

  it('counts a big GPU and never recommends the comparison preset', () => {
    const gpu = [{ vendor: 'nvidia' as const, name: 'x', vramBytes: 24 * GB }]
    expect(recommend(4 * GB, gpu).presetId).toBe('qwen3-vl-8b')
    expect(recommend(64 * GB, []).presetId).toBe('qwen3-vl-8b')
  })
})

describe('describeHardware', () => {
  it('Apple Silicon → Metal', () => {
    const h = describeHardware(probe({ platform: 'darwin', arch: 'arm64' }))
    expect(h.accelerator).toBe('metal')
    expect(h.gpus[0]?.vendor).toBe('apple')
  })

  it('NVIDIA or a render node → Vulkan; nothing → CPU', () => {
    expect(describeHardware(probe({ nvidiaSmi: 'RTX 4090, 24564' })).accelerator).toBe('vulkan')
    const node = describeHardware(probe({ renderNode: true }))
    expect(node.accelerator).toBe('vulkan')
    expect(node.gpus[0]?.vendor).toBe('other')
    const cpu = describeHardware(probe())
    expect(cpu.accelerator).toBe('cpu')
    expect(cpu.gpus).toEqual([])
    expect(cpu.disk.freeBytes).toBe(100 * GB)
    expect(describeHardware(probe({ disk: null })).disk.freeBytes).toBeNull()
  })

  it('Intel Macs run on the CPU', () => {
    expect(pickAccelerator({ platform: 'darwin', arch: 'x64' }, [])).toBe('cpu')
  })
})
