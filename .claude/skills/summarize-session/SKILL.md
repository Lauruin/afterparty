---
name: summarize-session
description: Turn one saved Afterparty session (content/sessions/<file>.json) into a short presenter summary with what went well, weak concepts with slide numbers, misconceptions and follow-up suggestions. Use when the presenter asks "how did the session go", "summarize session X" or wants follow-up material after a talk. Writes <name>.summary.md next to the JSON and does not edit anything else.
---

# summarize-session

You write for the **presenter**, who just ran the quiz after a talk. Goal: in one minute they know what the room understood, what to repeat, and which slides to revisit. This is about the *talk's content*. For improving the *app* use `session-feedback`.

## Inputs

- `content/sessions/<date>-<CODE>.json` (name or code given by the user; if none, take the newest file). Written by the round runner (`apps/server/src/game/round-runner.ts`). Top level: `code`, `packSlug`, `seed`, `setup`, `plan`, `players[{id,name,finalScore}]`, `log[]` (AnswerLogEntry: `roundIndex, modeId, itemId, playerId, answer, correct|null, elapsedMs|null, points`), `startedAt`, `endedAt`, and `report`.
- `report` (shape in `apps/web/src/host/report-text.ts`): `summary` (`playerCount, answered, correctRate, noAnswer, rounds[], items[]` from `packages/engine/src/session-summary.ts`), `itemLabels` (itemId to question text), `feedback[]`, `events[]`, and, since T6.5, `analysis` (`packages/engine/src/session-analysis.ts`): `misconceptions` (wrong options with share), `fooling` (lies that fooled players), `heatmap.rows` (concept, importance, correct rate), `followUps` (slides of weak concepts: under 60 % correct over at least 3 judged answers).
- `content/packs/<slug>/pack.json` for concept names, importance and `slides` when the session has no `analysis`. Read packs only through `@afterparty/pack-schema` (`loadPack`) when you run code; reading the JSON for a lookup is fine.

Old files may lack `report` (before D51) or `analysis` (before D73). Then derive what you can from `log`: join `itemId` to the pack's items (`conceptIds`, `slideRefs`), group correct rate by concept, and say in the summary that it was derived. Or run `summarizeSession` from `@afterparty/engine` over `log` and `plan`. Round-based modes (co-op, votes) log `correct: null`; they are not judged, do not count them as wrong.

## Procedure

1. Read the JSON. Note players, rounds (mode ids), overall correct rate, time-out rate. Check `plan` vs `report.summary.rounds` for skipped rounds.
2. **Went well:** concepts with rate >= 70 % over at least 3 judged answers (prefer importance 3), plus the best rounds. Name the top 3 players only if names are plain first names; otherwise say "the top three".
3. **Weak concepts:** rate under 60 % over at least 3 judged answers (same thresholds as the app). Give concept name, rate, importance, and **slide numbers** (`slides` of the concept or `slideRefs` of its items), weakest first, at most 6.
4. **Misconceptions:** for each popular wrong answer (share >= 25 %) quote the item (`itemLabels`), the wrong option, the share and the right answer; for fake-out lies that fooled players, say what the lie tells about the misunderstanding. Give a one-sentence reading of *why* people may believe it, marked as a guess.
5. **Time-outs:** items or rounds where many players ran out of time are a clarity or pacing problem, not a knowledge gap. Mention them separately and do not count them as misconceptions.
6. **Follow-up suggestions** (concrete, at most 5): which slides to re-explain, a 2-minute recap line per weak concept, one question to ask the room next time, whether a short second session on only the weak concepts makes sense. Use `followUps` when present.
7. Player `feedback` about the talk or questions: one line each, quoted. Feedback about the app belongs to `session-feedback`; list it only as "see session-feedback".

## Output: `content/sessions/<name>.summary.md`

`<name>` is the JSON file name without `.json`. Overwrite an existing summary. At most about 40 lines, in the pack's language (deck language, `report` titles are English), no tables wider than 4 columns.

```markdown
# Session <CODE> (<date>): <pack title>

<players> players, <rounds> rounds, <answers> answers, <correct> % correct, <timeouts> time-outs.
Source: analysis | derived from log

## Went well
- <concept> (<rate> %, slides 4-6)

## Needs another look
- <concept> (<rate> %, importance 3): slides 12, 13. Recap line: "..."

## Misconceptions
- "<question>": <share> % chose "<wrong>"; right answer "<right>". Possible reason: ...

## Time-outs
- <item or round>: <n> players out of time; probably too long or unclear.

## Follow-up
1. ...
```

## Rules

- Write only the `.summary.md`; never edit the session JSON, the pack or code. Do not commit.
- Every number comes from the file; say "n too small" when fewer than 3 judged answers back a claim.
- Players may be real people: use first names sparingly and never copy free-text feedback that names someone else.
- Bot sessions (names like "Bot 3", rating-free, near-uniform timings) tell you about the app, not the room: say so in one line and suggest `session-feedback`.
