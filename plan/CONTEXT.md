# plan: how the work is planned and tracked

One job: say what to build next and record what was decided and done. Status lives in the task checkboxes of [milestones.md](milestones.md); history in [progress-log.md](progress-log.md).

## Files

| File | Holds | Load when |
|---|---|---|
| [milestones.md](milestones.md) | tasks T0.1…T7.9 with Goal / Steps / Done when, milestone gates | picking or closing a task |
| [decisions.md](decisions.md) | decision log D1… (§12) | before deciding anything unspecified; append after |
| [progress-log.md](progress-log.md) | one line per finished task (§14) | after closing a task (append) |
| [feedback-inbox.md](feedback-inbox.md) | triaged findings from session logs and player feedback (`session-feedback` skill) | before proposing fixes; after a session |
| [open-questions.md](open-questions.md) | questions for the user with defaults (§13) | when blocked on a product choice |
| [stack.md](stack.md) | dependencies, versions, licenses (§5) | adding or upgrading a dependency |
| [vision.md](vision.md) | scope, principles, glossary (§1–§3) | unsure whether a feature fits |
| [overview.md](overview.md) | architecture sketch, repo layout, session setup, AI pipeline (§4, §6–§8) | orienting in the product |
| [testing.md](testing.md) | testing layers (§10) | writing tests |
| [release-checklist.md](release-checklist.md) | open-source readiness (§11) | before a public push |

Do NOT load the whole folder; open the one file the task needs.

## Rules (from the former §0)

- Milestones M0–M7 contain tasks (`T1.4`). Each task has _Goal_, _Depends on_, _Steps_, _Files_, _Done when_.
- Status markers: `[ ]` open, `[~]` in progress, `[x]` done, `[!]` blocked (say why in the progress log).
- Do tasks in order unless _Depends on_ says otherwise. Do not start a milestone before the previous milestone's **Gate** passed.
- Playbook for one task: [`.claude/skills/next-task/SKILL.md`](../.claude/skills/next-task/SKILL.md).
- Unspecified? Pick the simplest option consistent with [docs/agent-rules.md](../docs/agent-rules.md) and append it to [decisions.md](decisions.md). Do not invent features.

## Check

A task is closed only when its _Done when_ holds and `pnpm check` passes; then tick it in milestones.md and append to progress-log.md.
