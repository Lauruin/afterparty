# Afterparty: agent entry

AI-first multiplayer quiz party game: a presentation PDF becomes a quiz pack (`content/packs/<slug>/`); the room plays game modes on a shared screen (`/host`) with phones as controllers (`/play`). TypeScript pnpm monorepo. Rules for all work: [docs/agent-rules.md](docs/agent-rules.md) (read it first, every session).

## Where things live

| Folder | What it holds |
|---|---|
| `plan/` | what to build next, decisions, progress: [plan/CONTEXT.md](plan/CONTEXT.md) (`PLAN.md` only routes there) |
| `docs/` | specs (factory): architecture, pack format, game modes, question guide, art direction, risks |
| `map/` | system map of the code: nouns, processes, "what does a change hit": [map/AGENTS.md](map/AGENTS.md) |
| `apps/` | `server` (Colyseus + HTTP), `web` (all routes), `bots` (headless players/host) |
| `packages/` | `pack-schema`, `ingest`, `generator` (in-app AI pack generation), `engine` (pure logic + director), `registry`, `theme` |
| `modes/` | one package per game mode: [modes/CONTEXT.md](modes/CONTEXT.md) |
| `content/` | `inbox/` PDFs, `packs/` generated packs, `examples/` committed example, `sessions/` results |
| `assets/` | third-party assets + [CREDITS.md](assets/CREDITS.md) |
| `.claude/skills/` | playbooks (plain markdown, usable by any agent) |

Every code folder has a `CONTEXT.md` contract: job, inputs to read, check.

## Route by task

| If you are asked to | Read | Then stop at |
|---|---|---|
| continue the plan / "next task" / a task id | [next-task playbook](.claude/skills/next-task/SKILL.md) → [plan/milestones.md](plan/milestones.md) | `pnpm check` green, task ticked, progress log line |
| build or change a game mode | [new-game-mode playbook](.claude/skills/new-game-mode/SKILL.md), [modes/CONTEXT.md](modes/CONTEXT.md) | the playbook's done checklist |
| turn a PDF into a quiz pack | [generate-pack playbook](.claude/skills/generate-pack/SKILL.md) | `pnpm pack:validate <slug>` 0 errors + review |
| import a pack that another agent wrote (Studio → Create → Import) | [docs/pack-format.md](docs/pack-format.md) §8, [content-pipeline](map/processes/content-pipeline.md) | the pack imports with 0 errors (`apps/server/src/pack-import/`) |
| review a pack | [review-pack playbook](.claude/skills/review-pack/SKILL.md) | `review.md` written |
| summarize a played session for the presenter | [summarize-session playbook](.claude/skills/summarize-session/SKILL.md) | `content/sessions/<name>.summary.md` written |
| improve the app from session logs / feedback / a pasted report | [session-feedback playbook](.claude/skills/session-feedback/SKILL.md), [plan/feedback-inbox.md](plan/feedback-inbox.md) | inbox rows appended, tasks proposed to the user |
| test the running game | [playtest playbook](.claude/skills/playtest/SKILL.md), `pnpm bots` | screenshots / bot run without errors |
| add a font, image or sound | [add-asset playbook](.claude/skills/add-asset/SKILL.md) | row in `assets/CREDITS.md` |
| change code and need to know what it hits | [map/effects/CONTEXT.md](map/effects/CONTEXT.md) | the cards it names |
| decide something unspecified | [plan/decisions.md](plan/decisions.md) | a new D-row appended |

## The one rule

Nothing is done until `pnpm check` (lint + typecheck + tests) passes. Commit or push only when the user asks.
