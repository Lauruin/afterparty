import type { AnswerLogEntry } from './types.ts'

/** One round of the plan as the summary needs it. */
export interface SummaryRound {
  modeId: string
  itemIds: readonly string[]
}

export interface SummaryInput {
  rounds: readonly SummaryRound[]
  log: readonly AnswerLogEntry[]
  /** Number of players who could have answered (players at the end of the session). */
  playerCount: number
  /** Round indexes the host skipped. */
  skippedRounds?: readonly number[]
}

export interface ItemSummary {
  itemId: string
  roundIndex: number
  modeId: string
  /** Answers given in time (elapsedMs !== null). */
  answered: number
  /** Answers that were judged right/wrong (correct !== null). */
  judged: number
  correct: number
  /** correct / judged, null when nothing was judged. */
  correctRate: number | null
  /** Players without an answer when the time ran out. */
  noAnswer: number
}

export interface RoundSummary {
  roundIndex: number
  modeId: string
  itemCount: number
  skipped: boolean
  answered: number
  correctRate: number | null
  noAnswer: number
  /** noAnswer / (itemCount × playerCount), 0..1. */
  timeoutRate: number
}

export interface SessionSummary {
  playerCount: number
  answered: number
  correctRate: number | null
  noAnswer: number
  rounds: RoundSummary[]
  items: ItemSummary[]
}

function rate(n: number, d: number): number | null {
  return d > 0 ? n / d : null
}

/**
 * Correctness and time-outs per item, round and session, from the answer log. Co-op and vote
 * rounds log `correct: null`; they count as answered but not judged. "No answer" is an estimate:
 * players at the end minus distinct players who answered the item in time.
 */
export function summarizeSession(input: SummaryInput): SessionSummary {
  const players = Math.max(0, input.playerCount)
  const skipped = new Set(input.skippedRounds ?? [])
  const items: ItemSummary[] = []
  const rounds: RoundSummary[] = []
  input.rounds.forEach((r, roundIndex) => {
    let rAnswered = 0
    let rJudged = 0
    let rCorrect = 0
    let rNoAnswer = 0
    for (const itemId of r.itemIds) {
      const entries = input.log.filter((e) => e.roundIndex === roundIndex && e.itemId === itemId)
      const answeredBy = new Set(entries.filter((e) => e.elapsedMs !== null).map((e) => e.playerId))
      const judged = entries.filter((e) => e.correct !== null)
      const correct = judged.filter((e) => e.correct === true).length
      // Items of a skipped round that nobody saw are not time-outs.
      const seen = entries.length > 0 || !skipped.has(roundIndex)
      const noAnswer = seen ? Math.max(0, players - answeredBy.size) : 0
      items.push({
        itemId,
        roundIndex,
        modeId: r.modeId,
        answered: answeredBy.size,
        judged: judged.length,
        correct,
        correctRate: rate(correct, judged.length),
        noAnswer,
      })
      rAnswered += answeredBy.size
      rJudged += judged.length
      rCorrect += correct
      rNoAnswer += noAnswer
    }
    const possible = r.itemIds.length * players
    rounds.push({
      roundIndex,
      modeId: r.modeId,
      itemCount: r.itemIds.length,
      skipped: skipped.has(roundIndex),
      answered: rAnswered,
      correctRate: rate(rCorrect, rJudged),
      noAnswer: rNoAnswer,
      timeoutRate: possible > 0 ? rNoAnswer / possible : 0,
    })
  })
  const judged = items.reduce((s, i) => s + i.judged, 0)
  const correct = items.reduce((s, i) => s + i.correct, 0)
  return {
    playerCount: players,
    answered: items.reduce((s, i) => s + i.answered, 0),
    correctRate: rate(correct, judged),
    noAnswer: items.reduce((s, i) => s + i.noAnswer, 0),
    rounds,
    items,
  }
}
