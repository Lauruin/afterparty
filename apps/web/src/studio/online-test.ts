/**
 * "Test connection" for a hosted OpenAI-compatible provider: `POST /api/engines/test`
 * (kind `other`). Local result types on purpose: the engines module is still evolving.
 */

type TestError = { code: string; message: string }

export type OnlineTestResult = {
  reachable: boolean
  models: string[]
  listError: TestError | null
  text: { ok: true; ms: number } | { ok: false; error: TestError } | null
  image: { state: 'yes' | 'unsure' | 'no' | 'error'; error: TestError | null } | null
}

export type OnlineTestInput = { baseUrl: string; model?: string; apiKey?: string }

export async function testOnline(
  input: OnlineTestInput,
  signal?: AbortSignal,
): Promise<OnlineTestResult> {
  const model = input.model?.trim()
  const apiKey = input.apiKey?.trim()
  const r = await fetch('/api/engines/test', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      kind: 'other',
      baseUrl: input.baseUrl.trim(),
      ...(model ? { model } : {}),
      ...(apiKey ? { apiKey } : {}),
    }),
    signal,
  })
  const body = (await r.json().catch(() => ({}))) as Partial<OnlineTestResult> & {
    error?: string
  }
  if (!r.ok) throw new Error(body.error ?? `HTTP ${r.status}`)
  return {
    reachable: body.reachable === true,
    models: Array.isArray(body.models) ? body.models : [],
    listError: body.listError ?? null,
    text: body.text ?? null,
    image: body.image ?? null,
  }
}

export type TestLine = {
  /** i18n key below `studio.optionsAi.test.` */
  key: string
  ok: boolean
  values?: Record<string, number | string>
}

const isAuth = (e: TestError | null) => e?.code === 'auth'

/** Short human findings of a test, most important first. Never contains the key. */
export function describeTest(r: OnlineTestResult): TestLine[] {
  const auth = isAuth(r.listError) || (r.text?.ok === false && isAuth(r.text.error))
  if (auth) return [{ key: 'auth', ok: false }]
  if (!r.reachable) return [{ key: 'unreachable', ok: false }]
  const lines: TestLine[] = [{ key: 'reachable', ok: true }]
  if (r.models.length > 0) {
    lines.push({ key: 'models', ok: true, values: { count: r.models.length } })
  } else {
    lines.push({ key: 'noModels', ok: false })
  }
  if (r.text === null) {
    lines.push({ key: 'pickModel', ok: true })
    return lines
  }
  if (!r.text.ok) {
    lines.push({ key: 'textFailed', ok: false })
    return lines
  }
  lines.push({ key: 'textOk', ok: true, values: { seconds: (r.text.ms / 1000).toFixed(1) } })
  const state = r.image?.state
  if (state === 'yes') lines.push({ key: 'imageYes', ok: true })
  else if (state === 'unsure') lines.push({ key: 'imageUnsure', ok: false })
  else if (state === 'no') lines.push({ key: 'imageNo', ok: false })
  else lines.push({ key: 'imageError', ok: false })
  return lines
}
