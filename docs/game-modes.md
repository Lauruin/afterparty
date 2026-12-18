# Game modes

Mode names here are our own. The mechanics are inspired by common game genres; do not reuse names, characters or art from existing games.

## Overview

| id                   | Milestone | Category | Item types                | Players (min / best / max, teams above) | s/item | Energy |
| -------------------- | --------- | -------- | ------------------------- | --------------------------------------- | ------ | ------ |
| `pop-quiz`           | M1        | speed    | mcq, truefalse, oddOneOut | 1 / 3–60 / 150                          | 25     | 2      |
| `fork-in-the-road`   | M2        | speed    | mcq, truefalse            | 2 / 4–60 / 150                          | 30     | 3      |
| `boss-battle`        | M2        | coop     | mcq, truefalse            | 1 / 3–60 / 150                          | 30     | 3      |
| `label-it`           | M3        | slide    | label                     | 1 / 2–60 / 150                          | 45     | 1      |
| `put-in-order`       | M3        | slide    | ordering                  | 1 / 2–60 / 150                          | 40     | 1      |
| `spot-the-mistake`   | M3        | slide    | spotError                 | 1 / 2–60 / 150                          | 35     | 2      |
| `piece-together`     | M3        | breather | puzzle                    | 2 / 3–20 / 20, teams above 20           | 90     | 2      |
| `fake-out`           | M4        | social   | bluff                     | 3 / 4–10 / 10, teams above 10           | 90     | 2      |
| `confidently-wrong`  | M4        | creative | misconception             | 3 / 4–10 / 10, teams above 10           | 100    | 2      |
| `dont-say-it`        | M4        | social   | term                      | 3 / 4–30 / 150                          | 60     | 3      |
| `sketch-it`          | M5        | creative | term                      | 3 / 4–12 / 150 (only a subset draws)    | 90     | 3      |
| `match-up`           | M5        | speed    | matching                  | 1 / 2–60 / 150                          | 40     | 2      |
| `where-do-you-stand` | M5        | breather | opinion                   | 2 / 5–150 / 150                         | 40     | 1      |
| `all-in` (modifier)  | M6        | –        | applied to pop-quiz       | –                                       | –      | –      |

`s/item` is the director's planning value (`secondsPerItem`). `overheadSeconds` is 15 for every mode unless stated otherwise.

## Shared rules for all modes

- **Every answer phase** shows a countdown on the host and the phone. Phones show "Answer locked ✓" after submitting. The first submission is final, except in modes that say otherwise.
- **The phase ends early** when all _connected_ players have answered (`canEndEarly`).
- **Reveal** always shows the correct answer, the `explanation` and a thumbnail of the source slide (`slideRefs[0]`) on the host. This is the learning moment, so never skip it. Minimum 6 s.
- **Late joiners** join at the next item; they get 0 points for missed items.
- **Disconnected players** keep their score; their stick figure turns grey.
- **Projector rules:** minimum font size 32 px at 1080p for answers, 44 px for prompts; answer options use colour **and** shape (circle, triangle, square, star); never show information only by colour.
- **Phone rules:** tap targets ≥ 48 px; no drag-and-drop where tapping works; everything fits on 360×640 without zooming.
- **Time scale setting** (Studio): 0.75× / 1× / 1.5× / 2× multiplies all answer phase durations (accessibility, non-native speakers). It is only the **starting pace**: host (header or `+`/`−` keys) and remote change it live in steps 0.75 / 1 / 1.25 / 1.5 / 2 ("Less time" / "More time", T7.16, D92). The running timer keeps its share (10 s left at 1× become 20 s at 2×; never less than 1 s), fixed phases (reading, reveal, intro) keep their time, later phases use the new pace. Modes read `ctx.settings.timeScale` when a phase starts and move their own per-item limit in `onTimerChange` (`shiftLimit`).

---

## pop-quiz

The classic quiz: everyone answers the same question as fast as possible.

- **Phases per item:** `question` (3 s: host shows the prompt only, so people read it) → `answer` (20 s mcq/oddOneOut, 12 s truefalse; host shows the options with shapes) → `reveal` (6 s: correct option highlighted, answer distribution bars, explanation, slide thumbnail) → `leaderboard` (4 s, every 3rd item and after the last).
- **Controller:** 4 big coloured buttons with shapes (2 for true/false), no text by default (the text is on the host screen), with a setting "show answer text on phones" (default on when the host is not visible, e.g. remote sessions).
- **Scoring:** architecture §7.3.
- **oddOneOut:** prompt "Which one does not belong?"; reveal shows `reason`.
- **Edge cases:** all wrong → host shows "Tricky one!" plus the explanation for longer (10 s).
- **Bot:** answers correctly with probability `accuracy` after 2 to 12 s.

## fork-in-the-road

Path runner. The crowd of stick figures walks along a path drawn over a faint, enlarged slide. At each fork, the branches are the answer options.

- **Phases per fork:** `approach` (3 s: crowd walks, prompt appears) → `choose` (20 s: phone shows the branch buttons A to D with shapes; on the host the players' figures move to the branch they chose, **without showing names**) → `collapse` (5 s: the wrong branches crumble, those figures fall with a doodle "aaah" and become ghosts) → `reveal` (5 s: explanation).
- **Risky shortcut:** every 3rd fork offers a choice first (`risk`, 6 s): "Take the shortcut?" Players who accept get a difficulty-3 item instead (separate private question on their phone, the host shows "Shortcut crew: N players"). Correct: ×1.5 points and they jump ahead on the track. Wrong: they fall. The director reserves difficulty-3 items for this.
- **Ghosts:** fallen players keep answering. A ghost who answers 2 in a row correctly revives at the next checkpoint. Ghosts earn 50% points. Nobody sits idle.
- **End:** after 6 to 8 forks. Ranking by points; living players get a +300 "survivor" bonus.
- **Host renderer:** Phaser. Figures are simplified to dots when > 60 players.
- **Edge case:** everyone falls → "Everyone's a ghost!" and all revive.

## boss-battle

Co-op finale. The whole room fights one boss made from a slide.

- **The boss ("slide monster"):** the slide crop with the most text blocks among `include` slides of the round's concepts, with doodled eyes, mouth and arms drawn on top (rough.js), idle wobble. HP = `players × items × 600` (tuned in playtests).
- **Phases per item:** `attack` (3 s: the boss "casts" the question, prompt on screen) → `answer` (20 s) → `qte` (3 s, only for correct answerers: a marker moves across a bar on the phone; tapping in the green zone gives ×1.5 damage, yellow ×1.25, miss ×1.0) → `resolve` (5 s: damage numbers fly at the boss; wrong answerers lose 1 of 3 hearts; explanation shown).
- **Hearts:** at 0 hearts a player is "downed" (still answers, deals 50% damage). If the team gets 80% correct on an item, all downed players revive with 1 heart.
- **Win / lose:** boss HP 0 before the items run out → victory animation, +500 for everyone. Otherwise the boss "escapes"; points still count. Personal points = damage dealt.
- **Accessibility:** Studio setting `qteEnabled` (default on); when off, every correct answer counts as ×1.25.
- **Host renderer:** Phaser.

## label-it

Labels on a diagram slide are masked; players assign them back.

- **Setup:** host shows the slide with the `hiddenBlockIds` covered by paper-coloured sketch boxes, each numbered 1 to N.
- **Phases per item:** `study` (5 s) → `assign` (40 s) → `reveal` (8 s: labels fly back into place; correct ones get a tick, the distribution per slot is shown).
- **Controller:** a list of label chips (hidden texts + `distractorLabels`, shuffled) and a row of slot buttons 1..N. Tap a chip, then tap a slot number. A small slide thumbnail with numbers is shown on top for orientation (tap to zoom). Changes are allowed until "Submit" or until the time runs out (then the current state is submitted).
- **Scoring:** partial credit (architecture §7.3).
- **Edge case:** slides with tiny labels: the host zooms into the bbox union of the hidden blocks (+15% margin).

## put-in-order

Put the steps of a process into the right order.

- **Phases:** `read` (4 s, steps shown shuffled on the host) → `order` (35 s) → `reveal` (8 s, animated sorting into the correct order).
- **Controller:** the steps as cards; tap them in order, and each tapped card gets its number. "Undo last" and "Reset" buttons. Submit when all are numbered.
- **Scoring:** fraction = longest correct subsequence length / number of steps (rewards almost-right answers fairly). Partial credit formula.

## spot-the-mistake

One label or value on a slide was altered by the AI. Find it.

- **Anti-giveaway technique:** the host re-renders the target block **and** 3 to 4 decoy blocks in the same "marker correction" style (a paper box over the original, text in the hand font, a slight rotation). The target shows `altered`, the decoys show their original text. All marked blocks look the same, so the altered one does not stand out visually.
- **Phases:** `look` (25 s: players tap the marked block they believe is wrong; blocks are labelled A to E) → `reveal` (8 s: the wrong one is crossed out and corrected with `original`; explanation).
- **Controller:** buttons A to E (with the marked text, D44) plus a slide thumbnail (tap to zoom).
- **Scoring:** standard speed scoring.

## piece-together

Co-op slide puzzle, a short breather between heavier rounds.

- **Setup:** the slide is cut into `cols × rows` pieces. Pieces are dealt to phones round-robin (each player has 1 to 4 pieces; with fewer pieces than players, players share pieces: the first to place wins it).
- **Phases:** `build` (max 90 s) → `reveal` (6 s: completed slide plus a 1-question bonus mcq from that slide, if available, in pop-quiz style).
- **Controller:** your pieces as thumbnails; tap a piece, then a cell number (the host shows a numbered grid). A wrong cell bounces the piece back with a small shake.
- **Scoring:** team bonus = `1000 × remaining time fraction` for everyone; +100 per piece placed correctly.
- **Teams above 20:** several boards side by side (one per team), and the race between teams counts. *(Not built yet, D45: above 20 players pieces are shared on one board. The bonus mcq at reveal is not built yet either.)*

## fake-out

Players write fake answers to a fill-in-the-blank fact; everyone then tries to find the truth.

- **Phases per item:** `write` (45 s: prompt with `____`; phones have a text field ≤ 40 characters) → `choose` (25 s: host lists all answers; phones show the same list **without your own lie**) → `reveal` (≈ 3 s per answer: lies one by one with who wrote them and who fell for them, then the truth with explanation).
- **Write rules:** if the lie matches the truth (`isMatch` with answer/acceptedAnswers) → private toast "Too close to the truth! Write another lie." Identical lies (normalised) are merged and credited to both authors. Players who do not write get one of the `aiDecoys` assigned as "their" lie (marked as AI, and they earn half points from it).
- **Option list:** truth + all lies + `aiDecoys` until there are ≥ 4 options; max 9 options. Order shuffled.
- **Scoring:** pick the truth +1000; each player fooled by your lie +500 to you; picking an AI decoy: 0.
- **Teams above 10:** teams of 3 to 5; one lie per team (any member may submit, the last edit wins, the team sees it live); everyone chooses individually but scores for the team.
- **Moderation:** lies appear in the presenter remote queue during `write`; hidden entries are removed before `choose`.
- **Implementation notes (D55):** a lie can be edited until `choose`; options are numbered 1–9; reveal ≈ 3 s per option (9–24 s).

## confidently-wrong

Players write the most convincing _wrong_ explanation of something from the talk. The room votes, then the truth is revealed.

- **Phases per item:** `write` (60 s: prompt such as "Why does a bigger chainring make pedalling harder?"; a text field ≤ 120 characters; an "inspire me" button shows one of the `seeds` that the player may rework) → `vote` (25 s: host shows all entries anonymously, max 8, a sample if more; phones vote for the **most convincing** one, not your own) → `truth` (10 s: the `truth` and explanation with the slide; the host frames it as "The boring truth:").
- **Scoring:** +300 per vote received; +200 bonus for the entry with the most votes.
- **Why this is learning:** the truth is contrasted with plausible errors, which helps people remember it. The report lists the winning wrong takes as "plausible misconceptions to address".
- **Teams above 10:** as in fake-out.
- **Moderation:** as in fake-out.

## dont-say-it

One player explains a term out loud without saying the forbidden words; everyone else guesses on their phones.

- **Turn order:** a different explainer per item (players who have not explained yet are preferred, chosen by RNG). The director plans `min(players, 5)` items.
- **Phases per item:** `ready` (5 s: the explainer's phone shows "Get ready, you're explaining!", the host shows who it is) → `explain` (45 s: the explainer's phone shows the `word` + `taboo` list; others type guesses ≤ 40 characters, unlimited attempts, guesses are **never shown publicly**) → `reveal` (5 s: the word, explanation, who guessed it in what order).
- **Matching:** `isMatch` against `word` + `acceptedAnswers`; `isClose` → private "close!" hint.
- **Scoring:** guessers: `1000 × (1 - elapsed / limit)`, minimum 300; explainer: +200 per correct guesser (max 2000).
- **Taboo violations:** honour system plus a "Buzz!" button on the presenter remote (−500 to the explainer, a buzzer sound and doodle on the host).
- **Scales well:** with 150 players, guessing is open to everyone.

## sketch-it

One player draws a term on their phone; the drawing appears on the big screen; the others guess.

- **Turns:** like dont-say-it; `min(players, 6)` drawers by default (the presenter can raise it to "everyone draws once" up to the number of available terms; "as many words as players" applies to small groups).
- **Phases per turn:** `pick` (8 s: the drawer chooses 1 of 3 terms with `drawability ≥ 2`) → `draw` (60 s: phone canvas with perfect-freehand, 3 colours, undo, clear; strokes are streamed to the **host only**, batched at most 20 times/s) → `reveal` (5 s).
- **Hints:** the host shows the word length as blanks; reveals 1 letter at 30 s and another at 45 s (not for words < 5 letters).
- **Guessing and scoring:** like dont-say-it.
- **No text or letters in drawings:** stated in the rules; the presenter can skip a turn from the remote.
- **Bandwidth:** each stroke batch is ≤ 200 points; the host receives the strokes; other phones only receive "X guessed it!" events.

## match-up

Match terms to definitions.

- **Phases:** `match` (35 s) → `reveal` (8 s).
- **Controller:** two columns; tap a left item, then a right item to connect them (a doodled line). Tap a connected item to undo.
- **Scoring:** partial credit (fraction of correct pairs).

## where-do-you-stand

Opinion slider; a discussion breather without right or wrong.

- **Phases:** `place` (20 s: a slider from `leftLabel` to `rightLabel`) → `show` (until `host:next`: the host shows a doodled histogram plus the `discussionPrompt`; the presenter can talk).
- **Scoring:** none by default. Optional variant "read the room": players also guess where the room average will land; points for closeness.

## all-in (modifier, M6)

Applies to pop-quiz items in the round marked as "final". Before each item, players see the concept name (not the question) and pick a confidence: 1×, 2× or 3×. Correct: points × multiplier. Wrong: lose `(multiplier - 1) × 500` (never below 0 total). Trains calibration: the report shows the average confidence vs accuracy.

Built (T6.3, D70): the "final" round is the session's last round when there are at least 2; a `wager` phase (6 s × time scale, ends when everyone picked, the pick may change until then) precedes each item; no pick = 1×; no answer counts as wrong; Studio toggle "all-in" (default on).

## Coins and power-ups (M6, D70)

Coins = floor(round points / 100) per player, synced as `PlayerState.coins`. Between rounds a **shop** phase (≤ 20 s × time scale, ends when every connected player bought, skipped or cannot afford anything) replaces the map when power-ups are on and someone can afford something for the next round; the host shows the session map and "N of M ready". One power-up per player for the NEXT round: `fifty-fifty` 20 (hides two wrong options on every question with ≥ 4 options, only on that phone), `shield` 10 (keeps the streak on one miss), `double` 20 (the next correct answer ×2). A mode lists what works via `ModeServer.powerUps(items)` (pop-quiz: all three; spot-the-mistake: shield, double); other modes show them disabled with the reason. Unused power-ups expire with their round; a round skipped at its intro refunds them.

## High Stakes bets (M6, D69, D76)

A poker-style wager in a `bets` phase between the round intro and a **player-vs-player** round (not coop/breather categories, not where-do-you-stand, not team rounds; only when at least 2 connected players have points; Studio toggle "High Stakes bets", default on). Bets are public: the host shows a doodle poker table with the pot in the middle and every seat's tier, stake or fold live (more than 12 players: the biggest stakes are seated, a tally counts everyone).

- **Open** (≤ 10 s × time scale): fold, 10 %, 25 %, 50 % or all-in **of your own points** (floored); tiers worth 0 points are not offered; one choice, final; no answer = fold.
- **Call** (≤ 8 s × time scale, only when someone is below the highest tier): call (move up to that tier of your own points) or fold (the open bet stays in the pot); no answer = fold. Both steps end early when every connected player at the table decided; host next ends a step, skip drops the round before any stake is taken.
- **Lock:** stakes leave the scores, then the round starts. **After the round:** poker side pots by stake; each goes to the best round score among the players still in who reached it (ties split, remainder to the earliest joiner); a part only folded players reached goes back to them. Results show "won the pot +X" (host) and won / returned / lost (phone). Logged as `bets` in the session JSON. Bots bet randomly.

---

## Adding a new mode

Use the skill `new-game-mode`. Proposals must state: the learning value (what does the player think about?), `secondsPerItem` and the share of time spent on non-learning activity, the item types (new type → update pack-format.md, the schema, the question-writing guide), and player limits.

---

## Future ideas (maybe, not scheduled)

Team-based modes. Most of them are **reskins or wrappers** around existing item types, so they need little new content. Decide after M4, when teams (T4.6) exist.

| Idea                                  | Mechanic                                                                                                                                                                                                                                                                                                                                             | Item types           | Notes                                                                                    |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- | ---------------------------------------------------------------------------------------- |
| **Three Ways** (explain / draw / act) | Board-game-style team round: each turn a team member gets a term, and the method is rolled on screen: _explain_ (like dont-say-it), _draw_ (like sketch-it) or _act it out_ (pantomime, no phone input). Their own team guesses for 45 s; if nobody does, the other teams get a 10 s "steal". The team figure moves forward on a doodled game board. | term                 | Reuses dont-say-it and sketch-it logic; acting needs no tech. Strong for 8 to 40 people. |
| **Huddle**                            | The team discusses, each member votes on their phone, and the majority answer counts (ties: the fastest). Points for team agreement.                                                                                                                                                                                                                 | mcq, truefalse       | A team wrapper for pop-quiz; encourages discussing the content.                          |
| **Tug of War**                        | Two teams; every correct answer pulls the rope, speed adds force.                                                                                                                                                                                                                                                                                    | mcq, truefalse       | A pure reskin of pop-quiz for 2 teams.                                                   |
| **Relay**                             | Team members answer in turn (the phone shows "your turn!"); a wrong answer passes the baton back.                                                                                                                                                                                                                                                    | mcq, truefalse, term | Everyone has to take part.                                                               |
| **Territory**                         | A doodle map of concept tiles; teams pick a tile and answer a question from that concept to claim it; contested tiles become duels.                                                                                                                                                                                                                  | all quiz types       | Nice for long sessions; also shows concept coverage visually.                            |
| **Chain Reaction**                    | Draw → guess → draw chain within a team (a telephone game); the final reveal shows how a term mutated.                                                                                                                                                                                                                                               | term                 | Very fun, low learning value: use as a breather only.                                    |
| **Racetrack**                         | Each player customises a car in the lobby or at round start (colour, body, decals, a name sticker). The cars race on a doodled track over a faint slide; correct answers boost, fast correct answers boost more, wrong answers stall the car briefly. Laps instead of a fixed item count. | mcq, truefalse       | A reskin of pop-quiz/fork-in-the-road with persistent car customisation (fits T7.8 cosmetics). User idea 2026-12-15. |
| **Football / sports match**           | Team game: two (or more) teams play a doodled football match; each attack is a question for the attacking team, correct answers pass/shoot, the defending team answers to block. Team score = goals. Other sports skins possible. | mcq, truefalse, term | Needs the team layer (T4.6). User idea 2026-12-15. |

General idea: a **team layer** that wraps any individual mode (team score = average or sum, team colours on the host, a team huddle phase before answering) could turn several modes into team modes at once. Evaluate it together with T4.6.
