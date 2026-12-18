# Afterparty system map

A walkable map of the code so an agent can answer "what is X" and "what else moves if I change it" without reading the tree. The code is the source of truth; cards cite `path:line` and never restate behaviour.

## Where things live

| Folder | What it holds |
|---|---|
| [objects/](objects/CONTEXT.md) | nouns, clustered: `pack/`, `room/`, `modes/`, `web/` (each with a generated `_index.md`) |
| [processes/](processes/CONTEXT.md) | verbs that actually run: content pipeline, session lifecycle, adding a mode |
| [effects/](effects/CONTEXT.md) | "changing X? open these cards" |
| `_meta/` | [schema](_meta/schema.md): card types, statuses, universes |
| `_templates/` | blank cards; a new card is a copy |
| `_tools/` | `index.py` (rebuild `_index.md`), `links.py` (check links) |

## Name collisions (product word = code name)

- **Pack** = a folder `content/packs/<slug>/`, loaded as `PackRuntime`; **item** = one entry of `items/<type>.json` (`Item`).
- **Session / room / game** = one Colyseus `GameRoom` with a 4-letter `code` (= `roomId`).
- **Round** = one `DirectedRound` of the plan, run by the round runner with one `ModeServer`.
- **Mode phase** (`state.modePhase`, e.g. `answer`) ≠ **room phase** (`state.phase`, e.g. `round`).
- **Host** = the big screen (`/host/:code`, role `host`); **controller** = a phone (`/play/:code`, role `player`).
- **Director** = `plan()` in `packages/engine/src/director/plan.ts`.

## Route

| If | Open |
|---|---|
| you need what a thing is | the cluster `_index.md` under `objects/` |
| you are about to change something | [effects/CONTEXT.md](effects/CONTEXT.md) |
| you need how a flow runs end to end | [processes/](processes/CONTEXT.md) |
| cards were added or changed | `python3 -I map/_tools/index.py map/objects/pack map/objects/room map/objects/modes map/objects/web map/processes` |
