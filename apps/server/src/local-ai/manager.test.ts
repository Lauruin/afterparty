import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import type { Item } from '@afterparty/pack-schema'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { silentLog, waitFor } from '../test-helpers.ts'
import { LLAMA_CPP_TAG } from './llama-release.ts'
import { createLocalAi, type LocalAi, sampleItemView } from './manager.ts'
import { presetById } from './presets.ts'
import { createRuntime } from './runtime.ts'
import { FAKE_LLAMA_SERVER, type FileServer, makeTar, startFileServer } from './test-fixtures.ts'

const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex')
const REV = 'e'.repeat(40)
const P = presetById('qwen3-vl-4b')
if (!P) throw new Error('preset missing')
const GGUF = Buffer.from('fake gguf model '.repeat(1000))
const MMPROJ = Buffer.from('fake projector '.repeat(200))
const ASSET = `llama-${LLAMA_CPP_TAG}-bin-ubuntu-x64.tar.gz`
const TGZ = gzipSync(
  makeTar([
    { path: `llama-${LLAMA_CPP_TAG}/`, dir: true },
    { path: `llama-${LLAMA_CPP_TAG}/llama-server`, data: FAKE_LLAMA_SERVER, mode: 0o755 },
    { path: `llama-${LLAMA_CPP_TAG}/libllama.so`, data: 'lib' },
  ]),
)

let srv: FileServer
beforeAll(async () => {
  srv = await startFileServer({
    [`/api/models/${P.repo}/revision/main`]: { kind: 'json', body: { sha: REV } },
    [`/api/models/${P.repo}/tree/${REV}`]: {
      kind: 'json',
      body: [
        { type: 'file', path: P.gguf, size: 1, lfs: { oid: sha(GGUF), size: GGUF.length } },
        { type: 'file', path: P.mmproj, size: 1, lfs: { oid: sha(MMPROJ), size: MMPROJ.length } },
      ],
    },
    [`/${P.repo}/resolve/${REV}/${P.gguf}`]: { kind: 'file', body: GGUF },
    [`/${P.repo}/resolve/${REV}/${P.mmproj}`]: { kind: 'file', body: MMPROJ },
    [`/repos/ggml-org/llama.cpp/releases/tags/${LLAMA_CPP_TAG}`]: {
      kind: 'json',
      body: {
        tag_name: LLAMA_CPP_TAG,
        assets: [{ name: ASSET, size: TGZ.length, digest: `sha256:${sha(TGZ)}` }],
      },
    },
    [`/gh/ggml-org/llama.cpp/releases/download/${LLAMA_CPP_TAG}/${ASSET}`]: {
      kind: 'file',
      body: TGZ,
    },
    '/ollama/api/tags': {
      kind: 'json',
      body: {
        models: [
          { name: 'qwen3-vl:8b', size: 6e9 },
          { name: 'llama3:8b', size: 4e9 },
        ],
      },
    },
  })
  // /api/show answers per model: a small router on top of the static map
  srv.routes.set('/ollama/api/show', {
    kind: 'json',
    body: { capabilities: ['completion', 'vision'] },
  })
})
afterAll(() => srv.close())

const made: LocalAi[] = []
afterEach(async () => {
  await Promise.all(made.splice(0).map((m) => m.close()))
})

const sampleItem = {
  id: 'mcq-001',
  type: 'mcq',
  conceptIds: ['c-01'],
  difficulty: 1,
  bloom: 'remember',
  slideRefs: [2],
  evidence: [],
  explanation: 'Because.',
  origin: 'ai',
  prompt: 'Which?',
  options: ['a', 'b', 'c'],
  correctIndex: 1,
} as Item

function make(extra: Partial<Parameters<typeof createLocalAi>[0]> = {}) {
  const modelsDir = mkdtempSync(join(tmpdir(), 'ap-models-'))
  const sampleCalls: string[] = []
  const ai = createLocalAi({
    modelsDir,
    packsDir: '/packs',
    log: silentLog,
    bases: { hf: srv.base, githubApi: srv.base, github: `${srv.base}/gh` },
    platform: { platform: 'linux', arch: 'x64' },
    env: { PATH: '' },
    runtime: createRuntime({ pollMs: 20, preferredPort: 0 }),
    freeBytes: async () => 10 * 1024 ** 3,
    ollamaUrl: `${srv.base}/ollama`,
    createProvider: (m) => ({
      id: 'openai',
      model: m.model,
      complete: async () => {
        throw new Error('not used')
      },
    }),
    sample: async (o) => {
      sampleCalls.push(o.packDir)
      return {
        slides: [2, 3],
        items: [sampleItem],
        dropped: [],
        usage: { inputTokens: 1, outputTokens: 1, cacheReadTokens: 0 },
        model: 'm',
      }
    },
    ...extra,
  })
  made.push(ai)
  return { ai, modelsDir, sampleCalls }
}

const settle = (ai: LocalAi) =>
  waitFor(() => ai.status().task?.state !== 'running', 5000, 'download task')

describe('createLocalAi', () => {
  it('downloads a preset (pinned revision, verified), installs llama-server, runs the managed model', async () => {
    const { ai, modelsDir, sampleCalls } = make()
    expect(ai.managedAvailable()).toBe(false)
    expect(ai.status().readiness).toBe('noActive')

    ai.downloadModel(P.id)
    expect(() => ai.downloadModel(P.id)).toThrow(/another download/)
    await settle(ai)
    const task = ai.status().task
    expect(task?.state).toBe('done')
    expect(task?.doneBytes).toBe(GGUF.length + MMPROJ.length)
    expect(readFileSync(join(modelsDir, P.id, P.gguf)).equals(GGUF)).toBe(true)
    const view = ai.status().presets.find((p) => p.id === P.id)
    expect(view).toMatchObject({ installed: true, exactSize: true, revision: REV })

    await ai.setActive(P.id)
    expect(ai.status().readiness).toBe('noBinary')
    ai.downloadRuntime('cpu')
    await settle(ai)
    expect(ai.status().task).toMatchObject({
      state: 'done',
      target: { kind: 'runtime', variant: 'cpu' },
    })
    expect(existsSync(join(modelsDir, 'llama.cpp', ASSET))).toBe(false) // archive removed
    expect(ai.status().binary?.source).toBe('downloaded')
    expect(ai.managedAvailable()).toBe(true)
    expect(() => ai.downloadRuntime('metal')).toThrow(/no metal build/)

    const m = await ai.managed()
    expect(m.model).toBe(P.id)
    expect(m.baseUrl).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/v1$/)
    expect(ai.status().runtime.status).toBe('ready')

    ai.startSample('gears')
    await waitFor(() => ai.status().sample?.state !== 'running', 5000, 'sample')
    expect(ai.status().sample).toMatchObject({ state: 'done', slides: [2, 3], presetId: P.id })
    expect(ai.status().sample?.items[0]).toMatchObject({ text: 'Which?', correctIndex: 1 })
    expect(sampleCalls).toEqual([join('/packs', 'gears')])

    // deleting the active model stops the server and clears the selection
    await ai.deleteModel(P.id)
    expect(ai.status().activePreset).toBeNull()
    expect(ai.status().runtime.status).toBe('stopped')
    expect(existsSync(join(modelsDir, P.id))).toBe(false)
  })

  it('never stops or switches llama-server under a managed generation or a test (D88)', async () => {
    let generating = false
    let releaseSample!: () => void
    const held = new Promise<void>((r) => {
      releaseSample = r
    })
    const { ai } = make({
      generationUsesModel: () => generating,
      sample: async () => {
        await held
        return {
          slides: [1],
          items: [],
          dropped: [],
          usage: { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0 },
          model: 'm',
        }
      },
    })
    ai.downloadModel(P.id)
    await settle(ai)
    ai.downloadRuntime('cpu')
    await settle(ai)
    await ai.setActive(P.id) // selecting while nothing uses the server is fine...
    generating = true
    await ai.managed()
    // ...but with a managed job queued or running every restart path is refused (409).
    await expect(ai.setActive(null)).rejects.toMatchObject({ status: 409 })
    await expect(ai.deleteModel(P.id)).rejects.toThrow(/pack generation/)
    await expect(ai.stop()).rejects.toThrow(/pack generation/)
    expect(() => ai.downloadRuntime('cpu')).toThrow(/pack generation/)
    expect(() => ai.startSample('gears')).toThrow(/pack generation/)
    expect(ai.status()).toMatchObject({ activePreset: P.id, runtime: { status: 'ready' } })

    // A running test blocks the same actions; the generation routes ask sampleRunning().
    generating = false
    ai.startSample('gears')
    expect(ai.sampleRunning()).toBe(true)
    await expect(ai.setActive(null)).rejects.toThrow(/Test on my deck/)
    await expect(ai.stop()).rejects.toThrow(/Test on my deck/)
    releaseSample()
    await waitFor(() => !ai.sampleRunning(), 5000, 'sample')
    await ai.stop()
    expect(ai.status().runtime.status).toBe('stopped')
  })

  it('refuses a download without enough disk space', async () => {
    const { ai } = make({ freeBytes: async () => 1000 })
    ai.downloadModel(P.id)
    await settle(ai)
    expect(ai.status().task).toMatchObject({ state: 'failed', error: { code: 'disk' } })
  })

  it('cancel keeps the partial download; a later download resumes it', async () => {
    srv.routes.set(`/${P.repo}/resolve/${REV}/${P.gguf}`, {
      kind: 'file',
      body: GGUF,
      stallAfter: 4000,
    })
    const { ai, modelsDir } = make()
    ai.downloadModel(P.id)
    await waitFor(() => (ai.status().task?.doneBytes ?? 0) >= 4000, 5000, 'first bytes')
    await new Promise((r) => setTimeout(r, 100))
    expect(ai.cancelDownload()).toBe(true)
    await settle(ai)
    expect(ai.status().task?.state).toBe('cancelled')
    expect(existsSync(join(modelsDir, P.id, `${P.gguf}.part`))).toBe(true)
    expect(ai.cancelDownload()).toBe(false)
    srv.routes.set(`/${P.repo}/resolve/${REV}/${P.gguf}`, { kind: 'file', body: GGUF })
    const before = srv.requests.length
    ai.downloadModel(P.id)
    await settle(ai)
    expect(ai.status().task?.state).toBe('done')
    const ranges = srv.requests.slice(before).filter((r) => r.path.endsWith(P.gguf))
    expect(ranges[0]?.range).toBe('bytes=4000-')
  })

  it('managed() and the test refuse when nothing is set up; setActive needs a download', async () => {
    const { ai } = make()
    await expect(ai.managed()).rejects.toThrow(/no local model is selected/)
    expect(() => ai.startSample('gears')).toThrow(/no local model/)
    await expect(ai.setActive(P.id)).rejects.toThrow(/download the model/)
    expect(() => ai.start()).toThrow(/no local model/)
  })

  it('prefers LLAMA_SERVER_PATH, then PATH', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'ap-bin-'))
    const { writeFakeLlamaServer } = await import('./test-fixtures.ts')
    const bin = writeFakeLlamaServer(dir)
    expect(make({ env: { PATH: `/nope:${dir}` } }).ai.status().binary).toEqual({
      source: 'path',
      path: bin,
    })
    expect(make({ llamaServerPath: bin }).ai.status().binary).toEqual({ source: 'env', path: bin })
    expect(make({ llamaServerPath: '/missing' }).ai.status().binary).toBeNull()
  })

  it('lists Ollama vision models, or reports it unreachable', async () => {
    const { ai } = make()
    const o = await ai.ollama()
    expect(o).toMatchObject({ reachable: true })
    expect(o.reachable && o.models.map((m) => m.name)).toEqual(['qwen3-vl:8b', 'llama3:8b'])
    const off = await make({ ollamaUrl: 'http://127.0.0.1:9' }).ai.ollama()
    expect(off.reachable).toBe(false)
  })
})

describe('sampleItemView', () => {
  it('shows the question text and the answer per type', () => {
    expect(sampleItemView(sampleItem)).toMatchObject({
      text: 'Which?',
      options: ['a', 'b', 'c'],
      correctIndex: 1,
    })
    const tf = {
      ...sampleItem,
      type: 'truefalse',
      statement: 'Yes.',
      isTrue: false,
    } as unknown as Item
    expect(sampleItemView(tf)).toMatchObject({ text: 'Yes.', isTrue: false, options: null })
  })
})
