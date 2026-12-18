# map: how to walk it

1. Start at the cluster index (`objects/<cluster>/_index.md`), open one card, follow its **See** link to the source.
2. Before a change, read the card's **If you change this**: Hits are first-order effects; Does not hit names the tempting wrong neighbour.
3. Universes (see [_meta/schema.md](_meta/schema.md)): **live** = in force; **leftover** = still present, not the main path; **ghost** = named but not wired (do not build against it).

Ghosts today: `host:hide`, `host:voidItem`, `host:rerollRound` (accepted by `GameRoom`, ignored by the round runner); the `/remote/:code` route (placeholder); team play (`teams` flag is planned, no mode implements it). (`pnpm playtest` is built: `apps/bots/src/playtest.ts`, T1.12.)

## Check
`python3 -I map/_tools/links.py .. --skip content` reports 0 broken links. A card marked `verified` carries a date and citations that still match the code.
