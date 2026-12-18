/** Clock sync and answer timing, architecture §7.1 and §7.2. */

export interface ClockSample {
  /** Client time when the ping was sent (`t`). */
  sentAt: number
  /** Client time when the pong arrived. */
  receivedAt: number
  /** Server time carried in the pong. */
  serverNow: number
}

/** Offset (server minus client, ms) from the sample with the lowest RTT. 0 without samples. */
export function estimateOffset(samples: readonly ClockSample[]): number {
  let best: { rtt: number; offset: number } | null = null
  for (const s of samples) {
    const rtt = s.receivedAt - s.sentAt
    if (rtt < 0) continue
    if (best === null || rtt < best.rtt) {
      best = { rtt, offset: s.serverNow - (s.sentAt + rtt / 2) }
    }
  }
  return best?.offset ?? 0
}

/** Countdown for the client: `phaseEndsAt - (nowClient + offset)`, never negative. */
export function remainingMs(phaseEndsAt: number, nowClient: number, offset: number): number {
  return Math.max(0, phaseEndsAt - (nowClient + offset))
}

/** Max one-way latency compensation in ms. */
export const MAX_LATENCY_COMPENSATION_MS = 300

export interface AnswerElapsedInput {
  /** Server time the answer arrived. */
  receivedAt: number
  /** Server time the question was shown. */
  shownAt: number
  /** Player's last measured round-trip time. */
  rttMs: number
  /** Time limit; the result is clamped to [0, limitMs]. */
  limitMs: number
}

export function answerElapsedMs(i: AnswerElapsedInput): number {
  const comp = Math.min(Math.max(i.rttMs, 0) / 2, MAX_LATENCY_COMPENSATION_MS)
  const elapsed = i.receivedAt - i.shownAt - comp
  return Math.min(Math.max(elapsed, 0), Math.max(i.limitMs, 0))
}
