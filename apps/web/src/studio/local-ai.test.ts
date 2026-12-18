import { describe, expect, it } from 'vitest'
import de from '../i18n/de.json'
import en from '../i18n/en.json'
import {
  fits,
  formatBytes,
  type Hardware,
  isBusy,
  type LocalAiStatus,
  type PresetView,
  presetState,
  showTaskDetail,
  type TaskView,
  taskErrorKey,
  taskFraction,
} from './local-ai.ts'

const GB = 1024 ** 3

const preset = (p: Partial<PresetView> = {}): PresetView => ({
  id: 'qwen3-vl-8b',
  name: 'Qwen3-VL 8B',
  role: 'default',
  repo: 'Qwen/Qwen3-VL-8B-Instruct-GGUF',
  gguf: 'a.gguf',
  mmproj: 'b.gguf',
  sizeBytes: 6 * GB,
  exactSize: false,
  revision: null,
  ramBytes: 8 * GB,
  german: 'notRated',
  license: 'Apache-2.0',
  installed: false,
  downloadedBytes: 0,
  ...p,
})

const task = (t: Partial<TaskView> = {}): TaskView => ({
  target: { kind: 'model', presetId: 'qwen3-vl-8b' },
  state: 'running',
  step: 'downloading',
  file: 'a.gguf',
  doneBytes: GB,
  totalBytes: 4 * GB,
  error: null,
  ...t,
})

describe('showTaskDetail', () => {
  it('hides the raw message where the title already says it (checksum shown twice)', () => {
    for (const c of ['checksum', 'size', 'disk']) expect(showTaskDetail(c)).toBe(false)
    for (const c of ['http', 'network', 'resolve', 'other']) expect(showTaskDetail(c)).toBe(true)
  })
})

describe('local-ai helpers', () => {
  it('formatBytes', () => {
    expect(formatBytes(6.2 * GB)).toBe('6.2 GB')
    expect(formatBytes(750 * 1024 ** 2)).toBe('750 MB')
    expect(formatBytes(0)).toBe('0 MB')
  })

  it('presetState: downloading beats installed/partial', () => {
    expect(presetState(preset(), null)).toBe('none')
    expect(presetState(preset({ downloadedBytes: 5 }), null)).toBe('partial')
    expect(presetState(preset({ installed: true }), null)).toBe('installed')
    expect(presetState(preset({ downloadedBytes: 5 }), task())).toBe('downloading')
    expect(presetState(preset(), task({ state: 'cancelled' }))).toBe('none')
    expect(presetState(preset(), task({ target: { kind: 'runtime', variant: 'cpu' } }))).toBe(
      'none',
    )
  })

  it('taskFraction', () => {
    expect(taskFraction(task())).toBe(0.25)
    expect(taskFraction(task({ totalBytes: 0, step: 'resolving' }))).toBe(0)
    expect(taskFraction(task({ step: 'extracting' }))).toBe(1)
    expect(taskFraction(task({ state: 'done' }))).toBe(1)
  })

  it('fits and isBusy', () => {
    const hw = { recommendation: { presetId: null, budgetBytes: 6 * GB } } as Hardware
    expect(fits(preset(), hw)).toBe(false)
    expect(fits(preset({ ramBytes: 5 * GB }), hw)).toBe(true)
    expect(fits(preset(), null)).toBeNull()
    const base = {
      task: null,
      runtime: { status: 'stopped' },
      sample: null,
    } as unknown as LocalAiStatus
    expect(isBusy(null)).toBe(false)
    expect(isBusy(base)).toBe(false)
    expect(isBusy({ ...base, task: task() })).toBe(true)
    expect(isBusy({ ...base, runtime: { ...base.runtime, status: 'starting' } })).toBe(true)
  })

  it('every dynamic i18n key exists in en and de', () => {
    const keys = [
      ...['default', 'lowRam', 'compare'].map((r) => `models.role.${r}`),
      ...['good', 'ok', 'weak', 'notRated'].map((g) => `models.german.${g}`),
      ...['metal', 'vulkan', 'cpu'].map((a) => `accel.${a}`),
      ...['ready', 'noActive', 'notInstalled', 'noBinary'].map((r) => `readiness.${r}`),
      ...['resolving', 'downloading', 'extracting'].map((s) => `task.${s}`),
      ...['stopped', 'starting', 'ready', 'failed'].map((s) => `runtime.status.${s}`),
      ...['env', 'path', 'downloaded', 'none'].map((s) => `runtime.binary.${s}`),
      ...['http', 'network', 'checksum', 'size', 'resolve', 'disk', 'other'].map((c) =>
        taskErrorKey(c).replace('studio.localAi.', ''),
      ),
    ]
    for (const lang of [en, de]) {
      const root = (lang as { studio: { localAi: Record<string, unknown> } }).studio.localAi
      for (const k of keys) {
        const v = k.split('.').reduce<unknown>((o, p) => (o as Record<string, unknown>)?.[p], root)
        expect(typeof v, k).toBe('string')
      }
    }
  })
})
