import { type ChildProcess, spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { delimiter, dirname } from 'node:path'

/**
 * The managed llama-server child process (D77, D80): one at a time, bound to 127.0.0.1, health
 * checked, stdout/stderr kept as a short log tail, stopped with the Afterparty server.
 */

export type RuntimeStatus = 'stopped' | 'starting' | 'ready' | 'failed'

export type RuntimeView = {
  status: RuntimeStatus
  presetId: string | null
  port: number | null
  error: string | null
  log: string[]
}

export type LaunchSpec = {
  binary: string
  model: string
  mmproj: string
  /** Served model name (`--alias`), the preset id. */
  alias: string
}

export type RuntimeOptions = {
  /** Port tried first, so the generator's step cache keeps one endpoint across restarts. */
  preferredPort?: number
  healthTimeoutMs?: number
  pollMs?: number
  /** Context size in tokens: 4 slide images plus the prompts fit in 16k. */
  ctxSize?: number
  fetch?: typeof fetch
  spawn?: typeof spawn
}

const LOG_LINES = 200
const LINE_MAX = 500
export const DEFAULT_PORT = 8181

/** llama-server arguments: only paths we built from a preset, numbers and fixed flags. */
export function llamaArgs(spec: LaunchSpec, port: number, ctxSize: number): string[] {
  return [
    '--model',
    spec.model,
    '--mmproj',
    spec.mmproj,
    '--alias',
    spec.alias,
    '--host',
    '127.0.0.1',
    '--port',
    String(port),
    '--ctx-size',
    String(ctxSize),
    '--n-gpu-layers',
    '99',
    '--jinja',
  ]
}

/** Appends output to a bounded line buffer (partial last line kept in `rest`). */
export function appendLog(lines: string[], rest: string, chunk: string): string {
  const parts = (rest + chunk).split(/\r?\n/)
  const tail = parts.pop() ?? ''
  for (const p of parts) if (p.trim()) lines.push(p.slice(0, LINE_MAX))
  if (lines.length > LOG_LINES) lines.splice(0, lines.length - LOG_LINES)
  return tail.slice(-LINE_MAX * 4)
}

function portFree(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const s = createServer()
    s.once('error', () => resolve(false))
    s.listen(port, '127.0.0.1', () => s.close(() => resolve(true)))
  })
}

async function freePort(preferred: number): Promise<number> {
  if (preferred > 0 && (await portFree(preferred))) return preferred
  return new Promise((resolve, reject) => {
    const s = createServer()
    s.once('error', reject)
    s.listen(0, '127.0.0.1', () => {
      const addr = s.address()
      const port = typeof addr === 'object' && addr ? addr.port : 0
      s.close(() => resolve(port))
    })
  })
}

/** Names of variables that hold credentials (API keys, tokens, the Studio password). */
const SECRET_ENV = /(^|_)(API_?KEY|TOKEN|SECRET|PASSWORD|PASSWD|CREDENTIALS?)($|_)/i

/**
 * Environment of the llama-server child: the server's own minus every credential (the binary is
 * third-party code and needs none of them), plus the library search path next to the binary
 * (the release archives ship their .so/.dylib files there).
 */
export function childEnv(
  binary: string,
  base: NodeJS.ProcessEnv = process.env,
  platform: string = process.platform,
): NodeJS.ProcessEnv {
  const dir = dirname(binary)
  const env: NodeJS.ProcessEnv = {}
  for (const [k, v] of Object.entries(base)) if (!SECRET_ENV.test(k)) env[k] = v
  const key =
    platform === 'darwin' ? 'DYLD_LIBRARY_PATH' : platform === 'win32' ? 'PATH' : 'LD_LIBRARY_PATH'
  env[key] = env[key] ? `${dir}${delimiter}${env[key]}` : dir
  return env
}

export function createRuntime(opts: RuntimeOptions = {}) {
  const doFetch = opts.fetch ?? fetch
  const doSpawn = opts.spawn ?? spawn
  const healthTimeout = opts.healthTimeoutMs ?? 300_000
  const pollMs = opts.pollMs ?? 500
  let child: ChildProcess | null = null
  let view: RuntimeView = { status: 'stopped', presetId: null, port: null, error: null, log: [] }
  let stopping: Promise<void> | null = null
  /** ensure() calls run one after another, so two callers never launch two servers. */
  let ensureChain: Promise<unknown> = Promise.resolve()
  const killOnExit = () => child?.kill('SIGKILL')

  const baseUrl = () => `http://127.0.0.1:${view.port}/v1`

  async function waitHealthy(proc: ChildProcess, port: number, failure: () => string | null) {
    const until = Date.now() + healthTimeout
    while (Date.now() < until) {
      const failed = failure()
      if (failed) throw new Error(failed)
      if (proc.exitCode !== null || proc.signalCode !== null) {
        throw new Error(`llama-server exited (${proc.exitCode ?? proc.signalCode})`)
      }
      if (child !== proc) throw new Error('stopped')
      try {
        const r = await doFetch(`http://127.0.0.1:${port}/health`, {
          signal: AbortSignal.timeout(2000),
        })
        await r.body?.cancel()
        if (r.ok) return
      } catch {
        // not listening yet
      }
      await new Promise((r) => setTimeout(r, pollMs))
    }
    throw new Error(
      `llama-server did not become ready within ${Math.round(healthTimeout / 1000)} s`,
    )
  }

  async function launch(spec: LaunchSpec): Promise<string> {
    const log: string[] = []
    // "starting" before the first await, so status() and a stop() see it at once.
    view = { status: 'starting', presetId: spec.alias, port: null, error: null, log }
    const port = await freePort(opts.preferredPort ?? DEFAULT_PORT)
    if (view.log !== log || view.status !== 'starting') throw new Error('stopped')
    view = { ...view, port }
    const proc = doSpawn(spec.binary, llamaArgs(spec, port, opts.ctxSize ?? 16_384), {
      cwd: dirname(spec.binary),
      env: childEnv(spec.binary),
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    })
    child = proc
    process.once('exit', killOnExit)
    let rest = ''
    let spawnError: string | null = null
    const onData = (d: Buffer) => {
      rest = appendLog(log, rest, d.toString('utf8'))
    }
    proc.stdout?.on('data', onData)
    proc.stderr?.on('data', onData)
    proc.once('error', (e) => {
      spawnError = `llama-server could not be started: ${e.message}`.slice(0, LINE_MAX)
      log.push(spawnError)
      process.removeListener('exit', killOnExit)
      if (child === proc) child = null
    })
    proc.once('exit', (code, signal) => {
      process.removeListener('exit', killOnExit)
      if (child !== proc) return
      child = null
      if (view.status === 'ready' || view.status === 'starting') {
        view = {
          ...view,
          status: 'failed',
          error: `llama-server exited (${code ?? signal})`,
        }
      }
    })
    try {
      await waitHealthy(proc, port, () => spawnError)
    } catch (e) {
      // Never leave a process behind; a deliberate stop() while starting keeps its "stopped" view.
      if (proc.exitCode === null && proc.signalCode === null) proc.kill('SIGKILL')
      if (child === proc || spawnError) {
        child = null
        view = { ...view, status: 'failed', error: (e as Error).message }
      }
      throw e
    }
    view = { ...view, status: 'ready' }
    return baseUrl()
  }

  const runtime = {
    view: (): RuntimeView => ({ ...view, log: view.log.slice(-40) }),
    /**
     * Starts llama-server with this model (restarts it for another model); resolves with the
     * `/v1` base URL. Calls are serialized: a second caller waits and then reuses the server.
     */
    ensure(spec: LaunchSpec): Promise<string> {
      const run = ensureChain.then(async () => {
        if (stopping) await stopping
        if (child && view.status === 'ready' && view.presetId === spec.alias) return baseUrl()
        await runtime.stop()
        return launch(spec)
      })
      ensureChain = run.catch(() => {})
      return run
    },
    async stop(): Promise<void> {
      const proc = child
      if (!proc) {
        if (stopping) return stopping
        if (view.status !== 'failed') view = { ...view, status: 'stopped' }
        return
      }
      stopping = new Promise<void>((resolve) => {
        const force = setTimeout(() => proc.kill('SIGKILL'), 5000)
        proc.once('exit', () => {
          clearTimeout(force)
          resolve()
        })
        child = null
        view = { ...view, status: 'stopped', error: null }
        proc.kill('SIGTERM')
      }).finally(() => {
        stopping = null
      })
      return stopping
    },
  }
  return runtime
}

export type Runtime = ReturnType<typeof createRuntime>
