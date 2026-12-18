import type { SpeechEngine, SpeechJob } from './queue.ts'
import {
  DEFAULT_SERVER_VOICE,
  speechEndpoint,
  type TtsLanguage,
  type TtsSettings,
  toTtsLanguage,
} from './settings.ts'

/**
 * Natural voice from a local OpenAI-compatible TTS server (D54/D81, contract in docs/tts.md):
 * `POST {url}/v1/audio/speech` with a JSON body, audio in the response.
 */
export interface SpeechRequestBody {
  model: string
  input: string
  voice: string
  language: string
  response_format: 'wav'
}

export function speechRequestBody(s: TtsSettings, job: SpeechJob): SpeechRequestBody {
  const lang: TtsLanguage = toTtsLanguage(job.lang)
  return {
    model: s.model.replaceAll('{lang}', lang),
    input: job.text,
    voice: s.voices[lang].server || DEFAULT_SERVER_VOICE,
    language: lang,
    response_format: 'wav',
  }
}

export type TtsServerErrorKind = 'unconfigured' | 'network' | 'http' | 'empty' | 'timeout'

export class TtsServerError extends Error {
  constructor(
    readonly kind: TtsServerErrorKind,
    readonly status?: number,
  ) {
    super(`tts server: ${kind}${status ? ` ${status}` : ''}`)
  }
}

/**
 * Longest wait for the audio of one utterance. A question read later than this is no help any
 * more (players have read it), so the robot takes over; a server that needs longer is too slow.
 */
export const SERVER_TIMEOUT_MS = 10_000

/** Fetch the audio for one utterance. Aborting `signal` rejects with the abort reason. */
export async function fetchSpeech(
  s: TtsSettings,
  job: SpeechJob,
  signal: AbortSignal,
  fetchFn: typeof fetch = fetch,
  timeoutMs = SERVER_TIMEOUT_MS,
): Promise<Blob> {
  if (!s.serverUrl) throw new TtsServerError('unconfigured')
  const timeout = AbortSignal.timeout(timeoutMs)
  let res: Response
  try {
    res = await fetchFn(speechEndpoint(s.serverUrl), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(speechRequestBody(s, job)),
      signal: AbortSignal.any([signal, timeout]),
    })
  } catch (e) {
    if (signal.aborted) throw e
    // A browser reports CORS and connection problems alike as TypeError.
    throw new TtsServerError(timeout.aborted ? 'timeout' : 'network')
  }
  if (!res.ok) throw new TtsServerError('http', res.status)
  const blob = await res.blob()
  if (blob.size === 0) throw new TtsServerError('empty')
  return blob
}

/** Plays a blob and resolves when it ends; stops on abort. Browser only. */
export function playBlob(blob: Blob, volume: number, signal: AbortSignal): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) return resolve()
    const url = URL.createObjectURL(blob)
    const audio = new Audio(url)
    audio.volume = volume
    const done = (err?: Error) => {
      signal.removeEventListener('abort', onAbort)
      audio.pause()
      URL.revokeObjectURL(url)
      if (err) reject(err)
      else resolve()
    }
    const onAbort = () => done()
    signal.addEventListener('abort', onAbort, { once: true })
    audio.onended = () => done()
    audio.onerror = () => done(new TtsServerError('empty'))
    audio.play().catch((e: unknown) => done(e instanceof Error ? e : new Error(String(e))))
  })
}

export function createServerEngine(
  getSettings: () => TtsSettings,
  play: (blob: Blob, volume: number, signal: AbortSignal) => Promise<void> = playBlob,
  fetchFn: typeof fetch = fetch,
): SpeechEngine {
  return {
    async speak(job, signal) {
      const blob = await fetchSpeech(getSettings(), job, signal, fetchFn)
      if (signal.aborted) return
      await play(blob, job.volume, signal)
    },
  }
}
