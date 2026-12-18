---
name: next-task
description: Pick up, implement and close the next task from PLAN.md in Afterparty, with checks and progress logging. Use when the user says "continue", "next task", "work on the plan", names a task id like T1.4, or asks what to do next.
---

# next-task

A disciplined loop for working through PLAN.md. It keeps work small, verified and documented.

## 1. Pick

1. Read `PLAN.md` §9. Find the current milestone: the first one whose **Gate** is not passed.
2. If the user named a task (e.g. "T1.4"), take that one. Otherwise take the first `[ ]` task in that milestone whose _Depends on_ tasks are `[x]`. Skip `[!]` blocked tasks.
3. If the next task is a **human checkpoint**, prepare what the human needs (e.g. a session ready to play, sample items to judge) and ask the user. Don't mark it done yourself.
4. If the milestone's tasks are all done, check the **Gate** criteria; if they pass, say so and ask the user to confirm before moving to the next milestone.

## 2. Understand

1. Read every doc the task references, plus `docs/agent-rules.md`.
2. Read the existing code the task touches.
3. Write a short sub-plan (3 to 10 steps) in your reply to the user, or in your scratch notes for long tasks. Mark the task `[~]` in PLAN.md.
4. If the task is ambiguous: follow the simplest reading consistent with docs/agent-rules.md, and record the decision in plan/decisions.md. Ask the user only if the choice is expensive to reverse (data formats, public APIs, licensing, user-visible behaviour not covered by the docs).

## 3. Implement

- Small steps; run `pnpm check` often.
- Pure logic with unit tests first, wiring and UI second.
- Check library APIs in `node_modules/<pkg>/**/*.d.ts` or the official docs (docs/agent-rules.md rule 6).
- New dependency: check its license (docs/agent-rules.md rule 7) and add a row to plan/stack.md.
- Stay inside the task. Note follow-ups instead of doing them.

## 4. Verify

1. `pnpm check` passes.
2. For UI or flow changes: run the `playtest` skill and look at the screenshots.
3. Go through the task's **Done when** criteria one by one and confirm each with evidence (test name, command output, screenshot).

## 5. Close

1. Mark the task `[x]` in PLAN.md (or `[!]` with the reason in the progress log if blocked).
2. Append a line to plan/progress-log.md: `YYYY-MM-DD Txx: what was done; deviations; follow-ups`.
3. If you changed a spec or behaviour, update the doc in `docs/` in the same change.
4. Tell the user: what was done, how it was verified, what's next. Commit only if the user asks.
