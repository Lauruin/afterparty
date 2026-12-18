import { spawn } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { appendLog, childEnv, createRuntime, llamaArgs, type Runtime } from './runtime.ts'
import { writeFakeLlamaServer } from './test-fixtures.ts'

function setup(modelText = 'gguf') {
  const dir = mkdtempSync(join(tmpdir(), 'ap-rt-'))
  const binary = writeFakeLlamaServer(dir)
  writeFileSync(join(dir, 'm.gguf'), modelText)
  writeFileSync(join(dir, 'p.gguf'), 'mmproj')
  return { binary, model: join(dir, 'm.gguf'), mmproj: join(dir, 'p.gguf'), alias: 'qwen3-vl-4b' }
}

const runtimes: Runtime[] = []
function make(o: Parameters<typeof createRuntime>[0] = {}) {
  const rt = createRuntime({ pollMs: 20, preferredPort: 0, ...o })
  runtimes.push(rt)
  return rt
}
afterEach(async () => {
  await Promise.all(runtimes.splice(0).map((r) => r.stop()))
})

describe('llamaArgs / appendLog', () => {
  it('builds fixed flags around the preset paths', () => {
    const args = llamaArgs(
      { binary: 'b', model: '/m/a.gguf', mmproj: '/m/p.gguf', alias: 'x' },
      8181,
      16384,
    )
    expect(args).toEqual([
      '--model',
      '/m/a.gguf',
      '--mmproj',
      '/m/p.gguf',
      '--alias',
      'x',
      '--host',
      '127.0.0.1',
      '--port',
      '8181',
      '--ctx-size',
      '16384',
      '--n-gpu-layers',
      '99',
      '--jinja',
    ])
  })

  it('childEnv drops credentials and adds the library path', () => {
    const env = childEnv(
      '/m/llama.cpp/bin/llama-server',
      {
        PATH: '/usr/bin',
        HOME: '/home/u',
        CUDA_VISIBLE_DEVICES: '0',
        LD_LIBRARY_PATH: '/opt/cuda/lib',
        ANTHROPIC_API_KEY: 'sk-ant-x',
        OPENAI_API_KEY: 'sk-x',
        STUDIO_PASSWORD: 'pw',
        HF_TOKEN: 'hf_x',
        MY_SECRET: 's',
        TOKENIZERS_PARALLELISM: 'false',
      },
      'linux',
    )
    expect(env).toEqual({
      PATH: '/usr/bin',
      HOME: '/home/u',
      CUDA_VISIBLE_DEVICES: '0',
      LD_LIBRARY_PATH: '/m/llama.cpp/bin:/opt/cuda/lib',
      TOKENIZERS_PARALLELISM: 'false',
    })
    expect(childEnv('/b/llama-server', {}, 'darwin')).toEqual({ DYLD_LIBRARY_PATH: '/b' })
  })

  it('keeps whole lines, bounded', () => {
    const lines: string[] = []
    let rest = appendLog(lines, '', 'one\ntw')
    rest = appendLog(lines, rest, 'o\r\n\nthree')
    expect(lines).toEqual(['one', 'two'])
    expect(rest).toBe('three')
    for (let i = 0; i < 300; i++) rest = appendLog(lines, rest, `l${i}\n`)
    expect(lines.length).toBe(200)
  })
})

describe('createRuntime (fake llama-server)', () => {
  it('starts, waits for /health, logs, and stops', async () => {
    const rt = make()
    const spec = setup()
    const base = await rt.ensure(spec)
    expect(base).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/v1$/)
    const v = rt.view()
    expect(v.status).toBe('ready')
    expect(v.presetId).toBe('qwen3-vl-4b')
    expect(v.log.join('\n')).toMatch(/fake llama-server .*--mmproj/)
    // same model again: no restart
    expect(await rt.ensure(spec)).toBe(base)
    await rt.stop()
    expect(rt.view().status).toBe('stopped')
    await expect(fetch(`${base.replace('/v1', '')}/health`)).rejects.toThrow()
  })

  it('reports a crash with the log tail', async () => {
    const rt = make()
    await expect(rt.ensure(setup('crash'))).rejects.toThrow(/exited/)
    const v = rt.view()
    expect(v.status).toBe('failed')
    expect(v.log.join('\n')).toMatch(/failed to load model/)
  })

  it('gives up after the health timeout and kills the process', async () => {
    const rt = make({ healthTimeoutMs: 400 })
    await expect(rt.ensure(setup('hang'))).rejects.toThrow(/did not become ready/)
    expect(rt.view().status).toBe('failed')
  })

  it('reports a missing binary', async () => {
    const rt = make()
    const spec = { ...setup(), binary: '/nonexistent/llama-server' }
    await expect(rt.ensure(spec)).rejects.toThrow(/could not be started/)
    expect(rt.view().status).toBe('failed')
  })

  it('concurrent ensure() calls launch one server, also right after a stop', async () => {
    const spawned: ReturnType<typeof spawn>[] = []
    const rt = make({
      spawn: ((...a: Parameters<typeof spawn>) => {
        const p = spawn(...a)
        spawned.push(p)
        return p
      }) as typeof spawn,
    })
    const spec = setup()
    const [a, b] = await Promise.all([rt.ensure(spec), rt.ensure(spec)])
    expect(a).toBe(b)
    expect(spawned).toHaveLength(1)
    // Both callers resume after the same stop: still only one new process, none orphaned.
    const stopped = rt.stop()
    const [c, d] = await Promise.all([rt.ensure(spec), rt.ensure(spec)])
    await stopped
    expect(c).toBe(d)
    expect(spawned).toHaveLength(2)
    expect(spawned[0]?.exitCode !== null || spawned[0]?.signalCode !== null).toBe(true)
    expect(rt.view()).toMatchObject({ status: 'ready', presetId: 'qwen3-vl-4b' })
  })

  it('a stop while the server loads leaves no process behind', async () => {
    const spawned: ReturnType<typeof spawn>[] = []
    const rt = make({
      spawn: ((...a: Parameters<typeof spawn>) => {
        const p = spawn(...a)
        spawned.push(p)
        return p
      }) as typeof spawn,
    })
    const late = rt.ensure(setup('hang'))
    await new Promise((r) => setTimeout(r, 100))
    expect(rt.view()).toMatchObject({ status: 'starting', presetId: 'qwen3-vl-4b' })
    await rt.stop()
    await expect(late).rejects.toThrow(/stopped|exited/)
    expect(rt.view().status).toBe('stopped')
    const proc = spawned[0]
    await new Promise((r) => setTimeout(r, 50))
    expect(proc?.exitCode !== null || proc?.signalCode !== null).toBe(true)
  })

  it('switching the model restarts the server', async () => {
    const rt = make()
    const a = setup()
    await rt.ensure(a)
    await rt.ensure({ ...a, alias: 'qwen3-vl-8b' })
    expect(rt.view().presetId).toBe('qwen3-vl-8b')
    expect(rt.view().status).toBe('ready')
  })
})
