/** Pure helpers of `pnpm playtest` (T1.12): option parsing, stuck-phase detection, file names. */

export interface PlaytestOptions {
  pack: string
  /** Bot players next to the 3 phone browsers. */
  bots: number
  /** Comma list of mode ids for a manual plan; empty = Auto. */
  modes: string[]
  durationMin: number
  /** 0 = pick a free port. */
  port: number
  /** Overall limit for the whole run. */
  maxMinutes: number
  /** Output directory; empty = `playtest-output/<timestamp>`. */
  out: string
  /** Use this built web app instead of building one. */
  webDist: string
  maxShots: number
}

export const DEFAULT_OPTIONS: PlaytestOptions = {
  pack: 'bike-gears',
  bots: 10,
  modes: [],
  durationMin: 3,
  port: 0,
  maxMinutes: 15,
  out: '',
  webDist: '',
  maxShots: 60,
}

function int(name: string, raw: string, min: number, max: number): number {
  const n = Number(raw)
  if (!Number.isInteger(n) || n < min || n > max) {
    throw new Error(`--${name} must be an integer from ${min} to ${max}, got "${raw}"`)
  }
  return n
}

/** `--key value` pairs (the values of `parseArgs`); throws a readable error on bad input. */
export function parsePlaytestOptions(values: Record<string, string | undefined>): PlaytestOptions {
  const o = { ...DEFAULT_OPTIONS }
  if (values.pack !== undefined) {
    if (!/^[a-z0-9-]{1,40}$/.test(values.pack)) throw new Error(`invalid --pack "${values.pack}"`)
    o.pack = values.pack
  }
  if (values.bots !== undefined) o.bots = int('bots', values.bots, 0, 150)
  if (values.modes !== undefined) {
    o.modes = values.modes
      .split(',')
      .map((m) => m.trim())
      .filter(Boolean)
  }
  if (values.duration !== undefined) o.durationMin = int('duration', values.duration, 3, 120)
  if (values.port !== undefined) o.port = int('port', values.port, 0, 65535)
  if (values['max-minutes'] !== undefined) {
    o.maxMinutes = int('max-minutes', values['max-minutes'], 1, 120)
  }
  if (values.out !== undefined) o.out = values.out
  if (values['web-dist'] !== undefined) o.webDist = values['web-dist']
  if (values['max-shots'] !== undefined) o.maxShots = int('max-shots', values['max-shots'], 1, 500)
  return o
}

/** The server state fields the harness watches. */
export interface PhaseSnapshot {
  phase: string
  roundIndex: number
  modeId: string
  modePhase: string
  /** Server epoch ms of the phase end; 0 = no timer. */
  phaseEndsAt: number
  paused: boolean
}

/** Phases a person or the harness moves on; never "stuck". */
const WAITING_PHASES = new Set(['lobby', 'final'])
/** A phase without a timer that lasts longer than this is stuck. */
export const UNTIMED_LIMIT_MS = 120_000
/** Slack after the announced end of a phase. */
export const STUCK_SLACK_MS = 5_000

export function phaseKey(s: PhaseSnapshot): string {
  return `${s.roundIndex}/${s.phase}/${s.modeId}/${s.modePhase}`
}

/**
 * Stuck-phase detector: feed every state change, ask `stuckReason(now)` on a timer. A timed phase
 * is stuck once it is 5 s past its end (a phase that restarts its timer, e.g. the next question,
 * changes `phaseEndsAt` and counts as progress); an untimed one after 2 minutes. Paused sessions
 * never count.
 */
export class PhaseWatch {
  private current: PhaseSnapshot | null = null
  private since = 0
  private key = ''

  /** Returns true when the snapshot differs from the previous one in what matters. */
  update(s: PhaseSnapshot, now: number): boolean {
    const key = `${phaseKey(s)}/${s.phaseEndsAt}`
    const changed = key !== this.key
    if (changed || s.paused !== this.current?.paused) this.since = now
    this.key = key
    this.current = s
    return changed
  }

  stuckReason(now: number): string | null {
    const s = this.current
    if (!s || s.paused || WAITING_PHASES.has(s.phase)) return null
    if (s.phaseEndsAt > 0) {
      return now > s.phaseEndsAt + STUCK_SLACK_MS
        ? `phase ${phaseKey(s)} is ${Math.round((now - s.phaseEndsAt) / 1000)} s past its end`
        : null
    }
    return now - this.since > UNTIMED_LIMIT_MS
      ? `phase ${phaseKey(s)} has no timer and lasted over ${UNTIMED_LIMIT_MS / 1000} s`
      : null
  }
}

/** Screenshot file name: `03-r1-pop-quiz-question-host.png` (round is 1-based). */
export function shotName(n: number, s: PhaseSnapshot, view: string): string {
  const parts = [
    String(n).padStart(2, '0'),
    s.phase === 'round' ? `r${s.roundIndex + 1}` : '',
    s.modeId,
    s.modePhase,
    s.phase === 'round' ? '' : s.phase,
    view,
  ]
  const slug = parts
    .filter(Boolean)
    .join('-')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
  return `${slug}.png`
}

/** Key for "first time we see this kind of phase", so repeated questions are shot once. */
export function shotKey(s: PhaseSnapshot): string {
  return `${s.phase}/${s.modeId}/${s.modePhase}`
}

/** Console messages the harness does not count as errors (none known yet; keep this explicit). */
const IGNORED_CONSOLE: RegExp[] = []

export function isIgnoredConsoleError(text: string): boolean {
  return IGNORED_CONSOLE.some((re) => re.test(text))
}
