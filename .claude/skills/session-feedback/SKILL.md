---
name: session-feedback
description: Mine Afterparty session logs for improvements to the app itself. Reads session JSONs in content/sessions/ and/or a pasted "Copy report + logs" text (player feedback, connection logs, time-outs, warnings, errors, phase timings), triages findings into bug, UX, content, balance or performance with evidence, dedups against plan/feedback-inbox.md and plan/milestones.md, appends to plan/feedback-inbox.md and proposes tasks for the user to approve. Use when the user says "look at the session logs", "what went wrong in session X", "improve the app from feedback" or pastes a report. Never edits code, never commits.
---

# session-feedback

You are a triager. You turn evidence from real sessions into a short, deduplicated list of app problems and proposed tasks. You do **not** fix anything and you do **not** write tasks into `plan/milestones.md`: the user approves first.

**Read first:** `docs/agent-rules.md`, `plan/feedback-inbox.md` (if it exists), and the task list of `plan/milestones.md` (grep titles, not the whole file).

## Inputs

1. **Session JSONs** `content/sessions/<date>-<CODE>.json` (one, several, or "the newest N"). Fields: `code, packSlug, setup, plan, players, log[], startedAt, endedAt` and `report` (`summary`, `itemLabels`, `feedback[{name,text,rating,at}]`, `events[{at,text}]`, `analysis`). Types: `apps/web/src/host/report-text.ts`, `packages/engine/src/session-summary.ts`. Files from before D51 have no `report`; use `log` and `plan` only.
2. **Pasted report text** ("Copy report + logs", `reportMarkdown` in `apps/web/src/host/report-text.ts`, D51/D52). Sections: header with code, pack and settings; `## Rounds` table; `## Questions with time-outs or low correctness`; analysis sections; `## Player feedback`; `## Server events` (fenced, `HH:MM:SS.mmm text`); `## Host connection log` (this browser's connection log). Treat the paste as one session; if it has a code that also exists as a file, prefer the richer source and use the paste for the connection log.

Server event vocabulary (round runner): `session planned: N rounds for M players`, `teams: ...`, `host: next|pause|resume|hide ...`, `host: skipped round N (mode)`, `session finished`, `error in <mode>.onMessage(...)`. Anything containing `error`, `warn`, `failed`, `disconnect`, `reconnect`, `timeout` deserves attention.

## Procedure

1. **Inventory.** For each session: code, date, pack, player count, bots or humans (names like "Bot 3", identical timings, no feedback mean bots), `setup.settings` (timeScale, qte, phoneAnswerText), live pace changes (`report.pace`: start, current, `changes` with time and phase; many "more time" changes hint at too-short limits for this audience), rounds and modes played.
2. **Collect evidence** per session:
   - Player feedback: every entry, quoted with rating; group duplicates.
   - Errors and warnings: server events with `error`, connection log lines (disconnects, reconnects, long gaps), with timestamps.
   - Phase timings: derive from event timestamps and `startedAt/endedAt`; long gaps between `host: next` events show waiting. Rounds skipped by the host are a signal (why?).
   - Time-outs: `summary.rounds[].timeoutRate` and items with high `noAnswer`. Rounds above 30 % or single items above 50 % are findings; check whether the mode's time limit or the question length is the cause. Remember: `noAnswer` is an estimate (players at the end minus those who answered).
   - Correctness extremes: items at 0 % or 100 % over at least 5 judged answers (balance or content); items where a wrong option beats the right one (content: ambiguous or wrong key).
   - Scores: runaway leaders, negative or zero scores for everyone, all-equal results (balance bug candidates).
3. **Triage** each distinct finding into exactly one class:
   - `bug`: crash, error event, wrong state, lost player, scoring that contradicts `docs/game-modes.md`.
   - `UX`: confusion, unreadable text, tap problems, too slow or too fast flow, feedback quotes about usability.
   - `content`: pack item wrong, ambiguous, too hard or too easy (route to `review-pack` or `generate-pack`, name the item id and pack).
   - `balance`: scoring, timers or difficulty of a mode.
   - `performance`: lag, long phase gaps, reconnect storms, slow load.
   Severity: `high` (blocks play or loses data), `med` (visible to players), `low` (polish). Confidence: `seen` (direct evidence) or `suspected` (inferred; say what would confirm it).
4. **Dedup.** For each finding grep `plan/feedback-inbox.md` and `plan/milestones.md` (and `plan/decisions.md` for deliberate behaviour) by mode id, keyword and item id. If it exists: add the new session as extra evidence to the existing row (edit the Evidence cell, bump the count), do not add a row. If a milestone task already covers it, mark the row `covered: T<id>`. If a decision says it is intended, mark `by design: D<n>`.
5. **Append** new findings to `plan/feedback-inbox.md` (create it with the header below if missing). Never delete or rewrite other rows.
6. **Propose tasks**: group related findings (max 6 proposals) into tasks in the milestone format (`T<id> Title (S|M|L): Goal; Done when ...`). Use the next free T-id only as a suggestion (`T?.n` if unsure), each with a testable *Done when* (include the test or playtest that proves the fix and `pnpm check`). Put them in your final answer, not in milestones.md, and ask the user which to accept. After approval, a later turn may add them to `plan/milestones.md` and link the inbox row (`task: T<id>`).
7. Report in the final answer: sessions read, counts per class, new vs deduped rows, the proposals, and what you could not judge (missing report, bot-only data).

## `plan/feedback-inbox.md` format

```markdown
# Feedback inbox

Findings from session logs and player feedback, triaged by the `session-feedback` skill. Append only; the user decides which become tasks in [milestones.md](milestones.md). Status: `new`, `covered: T<id>`, `by design: D<n>`, `task: T<id>`, `rejected`, `fixed`.

| ID | Class | Sev | Finding | Evidence | Status |
|---|---|---|---|---|---|
| F1 | UX | med | Short statement | `2026-12-17-ABCD`: 3 of 6 timed out on mode X; quote "..." (Ann, 2 stars) | new |
```

`ID` is `F<n>`, the next number after the highest in the file. Evidence always has the session id (`<date>-<CODE>`) plus a count, a quote or a timestamp. Quote players verbatim but short; replace names of real people with "player" when the feedback is about a person.

## Rules

- Write only `plan/feedback-inbox.md`. Never edit code, packs, session files or milestones.md; never commit.
- No finding without evidence from a file or paste; no invented causes (label guesses `suspected`).
- Session files may contain player names: do not copy names into other files beyond first names in quotes, and do not paste raw logs into the inbox.
- Do not propose features the user has not asked for; propose fixes for observed problems, and ask when the fix is a product choice (then add it to `plan/open-questions.md` suggestions instead).
