import { createSpeechQueue, type SpeechEngine, type SpeechOutcome } from './queue.ts'
import type { TtsLanguage, TtsSettings } from './settings.ts'
import { cleanForSpeech } from './text.ts'

export interface SpeakerDeps {
  getSettings: () => TtsSettings
  isMuted: () => boolean
  getLang: () => TtsLanguage
  robot: SpeechEngine
  server: SpeechEngine
  /** Called when the server voice failed and the robot took over. */
  onFallback?: (error: unknown) => void
  now?: () => number
}

export interface SpeakOptions {
  /** Speak although TTS is switched off or muted (Studio "test voice"). */
  force?: boolean
  /** Which voice to use; see `SpeechJob.engine`. */
  engine?: 'auto' | 'robot' | 'server'
  /** Language to speak; default: the page language. */
  lang?: TtsLanguage
  /** Cut off whatever is playing or queued first (a new question replaces the old one). */
  interrupt?: boolean
}

/** After a server failure the robot is used directly for this long, so no question waits for a timeout. */
export const SERVER_RETRY_MS = 60_000

export interface Speaker {
  /** Null when nothing was spoken (off, muted, silent volume, empty text). */
  speak(text: string, opts?: SpeakOptions): Promise<SpeechOutcome | null>
  stop(): void
}

export function createSpeaker(deps: SpeakerDeps): Speaker {
  const now = deps.now ?? Date.now
  let serverDownUntil = 0

  const engine: SpeechEngine = {
    async speak(job, signal) {
      const mode = job.engine ?? 'auto'
      if (mode === 'robot') return deps.robot.speak(job, signal)
      if (mode === 'server') return deps.server.speak(job, signal)
      const useServer = deps.getSettings().serverUrl !== '' && now() >= serverDownUntil
      if (!useServer) return deps.robot.speak(job, signal)
      try {
        await deps.server.speak(job, signal)
      } catch (error) {
        if (signal.aborted) throw error
        serverDownUntil = now() + SERVER_RETRY_MS
        deps.onFallback?.(error)
        await deps.robot.speak(job, signal)
      }
    },
  }
  const queue = createSpeechQueue(engine)

  return {
    speak(text, opts = {}) {
      const s = deps.getSettings()
      if (!opts.force && (!s.enabled || deps.isMuted() || s.volume <= 0))
        return Promise.resolve(null)
      const clean = cleanForSpeech(text)
      if (!clean) return Promise.resolve(null)
      if (opts.interrupt) queue.stop()
      return queue.enqueue({
        text: clean,
        lang: opts.lang ?? deps.getLang(),
        volume: s.volume,
        ...(opts.engine ? { engine: opts.engine } : {}),
      })
    },
    stop: () => queue.stop(),
  }
}
