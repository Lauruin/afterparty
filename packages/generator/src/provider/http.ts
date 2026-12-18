import { scrubSecrets } from './scrub.ts'

export type ProviderErrorCode =
  | 'http' // non-retryable HTTP status (4xx) or retries used up
  | 'timeout'
  | 'network'
  | 'aborted' // the caller's AbortSignal fired (cancel)
  | 'refused' // the model declined (Anthropic stop_reason "refusal")
  | 'bad-response' // 2xx with a body we cannot read

/** Every provider failure. Messages are scrubbed of keys and safe to show and log. */
export class ProviderError extends Error {
  readonly code: ProviderErrorCode
  readonly status: number | undefined
  constructor(code: ProviderErrorCode, message: string, status?: number) {
    super(message)
    this.name = 'ProviderError'
    this.code = code
    this.status = status
  }
}

export type HttpOptions = {
  /** Injected in tests; defaults to the global fetch. */
  fetch?: typeof fetch
  /** Per attempt. */
  timeoutMs: number
  /** Retries after the first attempt on 429, 5xx, timeouts and network errors. */
  maxRetries: number
  /** First backoff delay; doubles per retry (plus jitter), capped at 60 s. */
  retryBaseMs: number
  /** Injected in tests to skip real waiting. */
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>
}

export const DEFAULT_HTTP: HttpOptions = { timeoutMs: 300_000, maxRetries: 3, retryBaseMs: 1000 }

const MAX_DELAY_MS = 60_000

export function isRetryableStatus(status: number): boolean {
  return status === 408 || status === 429 || status >= 500
}

/** Backoff before retry `attempt` (0-based); honours a Retry-After header in seconds. */
export function backoffMs(attempt: number, baseMs: number, retryAfter: string | null): number {
  const after = retryAfter === null ? Number.NaN : Number(retryAfter)
  if (Number.isFinite(after) && after >= 0) return Math.min(after * 1000, MAX_DELAY_MS)
  const exp = baseMs * 2 ** attempt
  return Math.min(exp + Math.floor(Math.random() * baseMs * 0.25), MAX_DELAY_MS)
}

function defaultSleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason)
    const t = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    const onAbort = () => {
      clearTimeout(t)
      reject(signal?.reason)
    }
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

/** Reads the error text out of an Anthropic, OpenAI, llama-server or Ollama error body. */
export function errorDetail(body: string): string {
  try {
    const j: unknown = JSON.parse(body)
    if (j && typeof j === 'object' && 'error' in j) {
      const e = (j as { error: unknown }).error
      if (typeof e === 'string') return e
      if (e && typeof e === 'object' && 'message' in e) {
        const m = (e as { message: unknown }).message
        if (typeof m === 'string') return m
      }
    }
  } catch {
    // not JSON: fall through to the raw text
  }
  return body
}

function clip(text: string, max = 300): string {
  const t = text.replace(/\s+/g, ' ').trim()
  return t.length > max ? `${t.slice(0, max)}…` : t
}

type Attempt =
  { ok: true; json: unknown } | { ok: false; error: ProviderError; retryAfter: string | null }

/**
 * POSTs JSON with a per-attempt timeout, retries with backoff and cancel. Returns the parsed
 * JSON body of a 2xx answer. Keys in `secrets` never appear in thrown messages.
 */
export async function postJson(
  url: string,
  headers: Record<string, string>,
  body: unknown,
  opts: HttpOptions & { signal?: AbortSignal; secrets: readonly (string | undefined)[] },
): Promise<unknown> {
  const doFetch = opts.fetch ?? fetch
  const sleep = opts.sleep ?? defaultSleep
  const scrub = (m: string) => scrubSecrets(m, opts.secrets)
  const host = new URL(url).host
  const payload = JSON.stringify(body)
  const cancelled = () => new ProviderError('aborted', 'Generation was cancelled')

  /** One attempt: a result, a retryable error, or a thrown fatal error. */
  async function attemptOnce(): Promise<Attempt> {
    const timeout = AbortSignal.timeout(opts.timeoutMs)
    const signal = opts.signal ? AbortSignal.any([opts.signal, timeout]) : timeout
    let res: Response
    let text: string
    try {
      res = await doFetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...headers },
        body: payload,
        signal,
      })
      text = await res.text()
    } catch (e) {
      if (opts.signal?.aborted) throw cancelled()
      if (timeout.aborted) {
        const error = new ProviderError(
          'timeout',
          `No answer from ${host} within ${opts.timeoutMs / 1000} s`,
        )
        return { ok: false, error, retryAfter: null }
      }
      const cause = e instanceof Error && e.cause instanceof Error ? e.cause : e
      const detail = cause instanceof Error ? cause.message : String(cause)
      const error = new ProviderError('network', scrub(`Cannot reach ${host}: ${clip(detail)}`))
      return { ok: false, error, retryAfter: null }
    }
    if (res.ok) {
      try {
        return { ok: true, json: JSON.parse(text) }
      } catch {
        throw new ProviderError('bad-response', `Invalid JSON from ${host}`, res.status)
      }
    }
    const error = new ProviderError(
      'http',
      scrub(`HTTP ${res.status} from ${host}: ${clip(errorDetail(text))}`),
      res.status,
    )
    if (!isRetryableStatus(res.status)) throw error
    return { ok: false, error, retryAfter: res.headers.get('retry-after') }
  }

  let last: ProviderError = new ProviderError('network', `Request to ${host} failed`)
  for (let attempt = 0; attempt <= opts.maxRetries; attempt++) {
    if (opts.signal?.aborted) throw cancelled()
    const r = await attemptOnce()
    if (r.ok) return r.json
    last = r.error
    if (attempt === opts.maxRetries) break
    try {
      await sleep(backoffMs(attempt, opts.retryBaseMs, r.retryAfter), opts.signal)
    } catch {
      throw cancelled()
    }
  }
  throw last
}
