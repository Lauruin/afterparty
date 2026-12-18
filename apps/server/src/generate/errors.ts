import {
  GenerationFailed,
  GeneratorInputError,
  ProviderError,
  scrubSecrets,
} from '@afterparty/generator'

/** What the Studio error view distinguishes (one i18n title each). */
export const JOB_ERROR_CODES = [
  'input', // the deck or the request does not fit (no ingest.json, slides outside the deck, PPTX without LibreOffice …)
  'auth', // the provider rejected the key (401/403)
  'http', // another HTTP error from the provider
  'network', // provider not reachable
  'timeout',
  'refused', // the model declined
  'bad-response', // the provider answered with something unreadable
  'failed', // a generation step failed after its retries
  'internal',
] as const
export type JobErrorCode = (typeof JOB_ERROR_CODES)[number]

export type JobError = { code: JobErrorCode; message: string }

/** A job failure whose message is already safe to show and log. */
export class JobFailed extends Error {
  constructor(readonly error: JobError) {
    super(error.message)
    this.name = 'JobFailed'
  }
}

const MAX_MESSAGE = 500

function providerCode(e: ProviderError): JobErrorCode {
  if (e.code === 'http') return e.status === 401 || e.status === 403 ? 'auth' : 'http'
  if (e.code === 'aborted') return 'internal'
  return e.code
}

/**
 * Turns any failure of a job into a `JobError` for the UI and the log. Known errors keep their
 * (scrubbed) message; unknown ones become a generic `internal` error, so a stack or a request
 * body never reaches the browser. `secrets` (the job's key) are removed from every message.
 */
export function toJobError(e: unknown, secrets: readonly (string | undefined)[]): JobError {
  const safe = (m: string) => scrubSecrets(m, secrets).slice(0, MAX_MESSAGE)
  if (e instanceof JobFailed) return { code: e.error.code, message: safe(e.error.message) }
  if (e instanceof ProviderError) return { code: providerCode(e), message: safe(e.message) }
  if (e instanceof GenerationFailed) return { code: 'failed', message: safe(e.message) }
  if (e instanceof GeneratorInputError) return { code: 'input', message: safe(e.message) }
  return { code: 'internal', message: 'internal error (see the server log)' }
}
