/** Text-to-speech settings (T7.11, D81): stored in the host browser's localStorage, parsed leniently. */
export const TTS_STORAGE_KEY = 'afterparty.tts'
export const TTS_LANGUAGES = ['en', 'de'] as const
export type TtsLanguage = (typeof TTS_LANGUAGES)[number]

export interface VoicePick {
  /** `SpeechSynthesisVoice.voiceURI` of the robot voice; '' = first voice matching the language. */
  robot: string
  /** Voice id sent to the local TTS server; '' = `DEFAULT_SERVER_VOICE`. */
  server: string
}

export interface TtsSettings {
  /** Master switch (host header). Off by default: the game never needs sound to be played. */
  enabled: boolean
  /** 0..1, applied to both engines. */
  volume: number
  /** Normalised base URL of a local OpenAI-compatible TTS server; '' = robot voice only. */
  serverUrl: string
  /** Model name for the server; `{lang}` is replaced by `en` / `de` (docs/tts.md). */
  model: string
  voices: Record<TtsLanguage, VoicePick>
}

export const DEFAULT_SERVER_VOICE = 'alloy'
export const DEFAULT_TTS_MODEL = 'tts-1'
export const DEFAULT_VOLUME = 0.8

export function defaultTtsSettings(): TtsSettings {
  return {
    enabled: false,
    volume: DEFAULT_VOLUME,
    serverUrl: '',
    model: DEFAULT_TTS_MODEL,
    voices: { en: { robot: '', server: '' }, de: { robot: '', server: '' } },
  }
}

const SPEECH_PATH = '/v1/audio/speech'

/**
 * Base URL of a TTS server from what the user typed: http(s) only, no query/hash, and a pasted
 * `/v1/audio/speech` (or `/v1`) suffix is removed. Returns null when it is not a usable URL.
 */
export function normalizeServerUrl(input: string): string | null {
  const raw = input.trim()
  if (!raw) return null
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return null
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
  const path = url.pathname
    .replace(/\/+$/, '')
    .replace(new RegExp(`${SPEECH_PATH}$`), '')
    .replace(/\/v1$/, '')
  return `${url.origin}${path}`
}

export function speechEndpoint(baseUrl: string): string {
  return `${baseUrl}${SPEECH_PATH}`
}

export function clampVolume(v: unknown): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return DEFAULT_VOLUME
  return Math.min(1, Math.max(0, v))
}

function str(v: unknown, max: number, fallback = ''): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : fallback
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

/** Never throws: broken or foreign JSON falls back to the defaults field by field. */
export function parseTtsSettings(raw: string | null): TtsSettings {
  const out = defaultTtsSettings()
  if (!raw) return out
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return out
  }
  if (!isRecord(data)) return out
  if (typeof data.enabled === 'boolean') out.enabled = data.enabled
  if ('volume' in data) out.volume = clampVolume(data.volume)
  out.serverUrl = normalizeServerUrl(str(data.serverUrl, 300)) ?? ''
  out.model = str(data.model, 100, DEFAULT_TTS_MODEL) || DEFAULT_TTS_MODEL
  if (isRecord(data.voices)) {
    for (const lng of TTS_LANGUAGES) {
      const pick = data.voices[lng]
      if (isRecord(pick))
        out.voices[lng] = { robot: str(pick.robot, 300), server: str(pick.server, 100) }
    }
  }
  return out
}

export function serializeTtsSettings(s: TtsSettings): string {
  return JSON.stringify(s)
}

/** `en-GB` / `de_AT` / `DE` to a supported language; anything else to English. */
export function toTtsLanguage(tag: string | undefined): TtsLanguage {
  const base = (tag ?? '').toLowerCase().split(/[-_]/)[0]
  return base === 'de' ? 'de' : 'en'
}
