import type { SpeechEngine, SpeechJob } from './queue.ts'

/**
 * The robot character (D81). `speechSynthesis` output cannot be routed through Web Audio (the
 * Web Speech API offers no stream or buffer), so the robot sound comes from low pitch and a
 * slightly slow rate on the utterance, not from an audio effect chain.
 */
export const ROBOT_PITCH = 0.35
export const ROBOT_RATE = 0.9

export interface VoiceInfo {
  voiceURI: string
  lang: string
  default?: boolean
}

/** The chosen voice if it still exists, else a default voice of the language, else any voice of the language, else none (browser default). */
export function pickVoice<V extends VoiceInfo>(
  voices: readonly V[],
  lang: string,
  preferredUri: string,
): V | null {
  const exact = preferredUri ? voices.find((v) => v.voiceURI === preferredUri) : undefined
  if (exact) return exact
  const base = lang.toLowerCase()
  const ofLang = voices.filter((v) => v.lang.toLowerCase().split(/[-_]/)[0] === base)
  return ofLang.find((v) => v.default) ?? ofLang[0] ?? null
}

/** The slice of `SpeechSynthesis` we use (so tests can fake it). */
export interface SynthLike {
  speak(u: SpeechSynthesisUtterance): void
  cancel(): void
  getVoices(): SpeechSynthesisVoice[]
}

export function createRobotEngine(
  synth: SynthLike,
  voiceFor: (lang: string) => string,
  makeUtterance: (text: string) => SpeechSynthesisUtterance = (t) =>
    new SpeechSynthesisUtterance(t),
): SpeechEngine {
  return {
    speak(job: SpeechJob, signal: AbortSignal) {
      return new Promise<void>((resolve, reject) => {
        if (signal.aborted) return resolve()
        const u = makeUtterance(job.text)
        u.lang = job.lang
        u.pitch = ROBOT_PITCH
        u.rate = ROBOT_RATE
        u.volume = job.volume
        const voice = pickVoice(synth.getVoices(), job.lang, voiceFor(job.lang))
        if (voice) u.voice = voice
        const onAbort = () => {
          synth.cancel()
          resolve()
        }
        signal.addEventListener('abort', onAbort, { once: true })
        const settle = () => signal.removeEventListener('abort', onAbort)
        u.onend = () => {
          settle()
          resolve()
        }
        u.onerror = (e) => {
          settle()
          if (e.error === 'canceled' || e.error === 'interrupted') resolve()
          else reject(new Error(`speech synthesis: ${e.error}`))
        }
        synth.speak(u)
      })
    },
  }
}

export function speechSynthesisAvailable(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window
}
