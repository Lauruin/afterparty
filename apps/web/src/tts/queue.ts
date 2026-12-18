/** Sequential speech queue (T7.11): one utterance at a time, never overlapping. Pure; engines are injected. */
export interface SpeechJob {
  text: string
  /** `en` or `de`. */
  lang: string
  /** 0..1. */
  volume: number
  /** `auto` (default): server voice if configured, robot as fallback. `robot` / `server`: that engine only, errors reported (Studio tests). */
  engine?: 'auto' | 'robot' | 'server'
}

export interface SpeechEngine {
  /** Resolves when the utterance ended. On abort it should settle quickly (resolve or reject). */
  speak(job: SpeechJob, signal: AbortSignal): Promise<void>
}

export type SpeechOutcome =
  { status: 'done' } | { status: 'stopped' } | { status: 'failed'; error: unknown }

interface Entry {
  job: SpeechJob
  resolve: (o: SpeechOutcome) => void
}

export interface SpeechQueue {
  enqueue(job: SpeechJob): Promise<SpeechOutcome>
  /** Abort the current utterance and drop everything queued. */
  stop(): void
  /** Number of jobs playing or waiting. */
  size(): number
}

/** `maxQueued` bounds the backlog; the oldest waiting job is dropped first. A job whose text is already playing or waiting is not added twice. */
export function createSpeechQueue(engine: SpeechEngine, maxQueued = 3): SpeechQueue {
  const waiting: Entry[] = []
  let current: { entry: Entry; abort: AbortController } | null = null

  const pump = (): void => {
    if (current) return
    const entry = waiting.shift()
    if (!entry) return
    const abort = new AbortController()
    const run = { entry, abort }
    current = run
    const finish = (o: SpeechOutcome): void => {
      entry.resolve(abort.signal.aborted ? { status: 'stopped' } : o)
      if (current === run) {
        current = null
        pump()
      }
    }
    let p: Promise<void>
    try {
      p = engine.speak(entry.job, abort.signal)
    } catch (error) {
      p = Promise.reject(error)
    }
    p.then(
      () => finish({ status: 'done' }),
      (error: unknown) => finish({ status: 'failed', error }),
    )
  }

  return {
    enqueue(job) {
      if (current?.entry.job.text === job.text) return Promise.resolve({ status: 'done' })
      const dup = waiting.find((e) => e.job.text === job.text)
      if (dup) return Promise.resolve({ status: 'done' })
      return new Promise<SpeechOutcome>((resolve) => {
        waiting.push({ job, resolve })
        while (waiting.length > maxQueued) waiting.shift()?.resolve({ status: 'stopped' })
        pump()
      })
    },
    stop() {
      for (const e of waiting.splice(0)) e.resolve({ status: 'stopped' })
      // Detach right away: engines stop synchronously on abort, so a following job may start at once.
      const run = current
      current = null
      if (run) {
        run.abort.abort()
        run.entry.resolve({ status: 'stopped' })
      }
    },
    size: () => waiting.length + (current ? 1 : 0),
  }
}
