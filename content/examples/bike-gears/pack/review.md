# Review of bike-gears (2026-12-15)

Validator: 0 errors / 0 warnings. 77 active items (mcq 24, truefalse 8, oddOneOut 3, ordering 1, matching 2, term 15, bluff 8, misconception 8, label 1, spotError 3, puzzle 2, opinion 2). Difficulty 25 / 39 / 13 (d1 / d2 / d3). Bloom (all items, as labelled) remember 35, understand 19, apply 12, analyze 7, evaluate 4. mcq positions 6/6/6/6; truefalse 4 true / 4 false. Concepts: c-01 6, c-02 15, c-03 5, c-04 8, c-05 10, c-06 17, c-07 8, c-08 12. No included slide without items.
Sample: all items (77 of 77). Slide images checked: 4, 7, 8, 9, 12 in detail; slides 3, 5, 6, 11, 13 against ingest text (plain text slides, text layer complete). No `instructions.md`.

Arithmetic check (all against the slide-8 and slide-9 formulas, 2.1 m wheel):

| Combo | Ratio (exact) | Deck ratio | m / pedal turn (exact) | Deck | km/h at 80 rpm (exact) | Deck |
| ----- | ------------- | ---------- | ---------------------- | ---- | ---------------------- | ---- |
| 34/34 | 1.000 | 1.00 | 2.100 | 2.10 | 10.08 | 10.1 |
| 34/17 | 2.000 | 2.00 | 4.200 | 4.20 | (not charted) | – |
| 50/20 | 2.500 | 2.50 | 5.250 | 5.25 | 25.20 | 25.2 |
| 50/11 | 4.545 | 4.55 | 9.545 | 9.55 | (not charted) | – |
| 48/12 | 4.000 | 4.00 | 8.400 | – | 40.32 | 40.3 |

All deck numbers are correct. All item answers that use them are correct (mcq-008 2.50, mcq-009 5.25 m, mcq-011 10.1 to 40.3, mcq-012 "about 4 times", tf-006, bluff-002 9.55, bluff-003 4.55, bluff-008 2.10, err-002 40.3 vs 30.3, err-003 9.55 vs 6.55, mat-002). One small slip: err-003's explanation (see minor findings).

## Summary

The pack is factually clean: I found no wrong answer, no item with two correct answers and no evidence that contradicts its item, and all arithmetic is correct. The main weakness is **depth**. Most items are recall of a slide sentence, and many are labelled one or two Bloom levels too high. Honestly labelled, only about 3 of the 32 mcq + truefalse items are apply or higher (the target is 20% or more), and most "difficulty 3" items are easy lookups. That matters because fork-in-the-road reserves d3 items for its risky shortcut. The calculation items mostly reuse the slide's own worked example (50 / 20 = 2.50, 2.50 x 2.1 = 5.25) and do not apply the rule to new numbers. Other systemic problems: give-aways between items that sit in different concepts (mostly around slide 8), the core concept c-04 has fewer items than three importance-2 concepts, several distractors and odd-one-out options are obviously wrong, and the hint that tells the director to avoid sketch-it contradicts the pack's own drawability ratings.

## Findings

### [major] Systemic: Bloom labels and difficulty inflated (mcq-008, mcq-009, mcq-010, mcq-011, mcq-013, mcq-015, mcq-018, mcq-019, mcq-021, mcq-023, tf-006, tf-007, odd-001, odd-002, odd-003, bluff-005)

- mcq-015 (d3 apply) "After shifting to a bigger rear cog, how does the ride change?" repeats the slide 7 title and step 5 ("The ratio is now lower: pedalling is easier, speed per turn is lower."), and slide 13 says it too. This is remember, d1 to d2.
- mcq-021 (d3 apply) asks for the deck's own example from slide 6 ("such as big chainring with the biggest cog"). This is remember.
- mcq-011 (d3 analyze) reads three bar labels off slide 9. This is understand, d1 to d2. tf-006 (d3 analyze) compares two bar labels: understand.
- mcq-008 and mcq-009 (apply) ask for the exact worked example printed on slide 8 ("Example: 50 / 20 = 2.50, so one pedal turn rolls 2.50 x 2.1 = 5.25 m"). This is remember, not apply.
- mcq-023 (evaluate) applies the slide 12 rule directly: apply. tf-007 (apply) is a verbatim slide 11 sentence: remember. mcq-010 and mcq-013 (understand) are table and list lookups: remember.
- odd-003 (d3 evaluate) is trivially easy (see the oddOneOut finding). bluff-005 (d3 understand) fills in the last word of a slide sentence.

Honestly relabelled, the only real higher-order items among mcq and truefalse are mcq-012 (analyze, proportionality from the formula), mcq-023 (apply) and arguably mcq-018. That is about 3 of 32 (≈ 10%), against the ≥ 20% target. Of the 13 d3 items, only mcq-012, err-003, bluff-002 and bluff-003 need real work.
Suggested fix: relabel the items above, and write 4 to 6 real apply/analyze items that use numbers **not** on the slides, for example "A 40-tooth chainring drives a 20-tooth cog. How far does one pedal turn roll a 2.1 m wheel?" (2.00 x 2.1 = 4.20 m); "Which is easier to pedal: 48 / 12 or 50 / 20?" (ratio 4.00 vs 2.50); "You pedal at 80 rpm in a ratio of 2.00. About how fast are you going?" (≈ 20.2 km/h, by proportion from slide 9); "Small chainring with the smallest cog: does slide 12 recommend it?" (no, which is a real transfer of the rule).

### [major] Give-aways between items in different concepts (mcq-008 / mcq-009, bluff-007 / mis-003, bluff-003 and mcq-008 / slide-8 spotErrors and reveals)

`notes.md` says overlapping items share concept ids so the director keeps them apart, but these pairs do not:
- mcq-009 (c-06) prompt "With a ratio of 2.50 and a 2.1 m wheel…" gives away the answer to mcq-008 (c-04, "50-tooth chainring and a 20-tooth cog… gear ratio?" → 2.50).
- mis-003 (c-03) prompt "What does a cadence of 80 rpm tell you?" gives away bluff-007 (c-06, "calculated at a cadence of ____ rpm" → 80). mcq-017 (c-07, "70 to 90 rpm") also narrows it down.
- err-001 and err-003 (c-06) show the full slide-8 table, including "4.55" and the footer "50 / 20 = 2.50". That gives away bluff-003 (c-04) and mcq-008 (c-04). Every reveal of a slide-8 item also shows the slide-8 thumbnail (game-modes.md shared rules).

Suggested fix: tag every slide-8 item (mcq-008, mcq-009, mcq-010, bluff-002, bluff-003, bluff-006, bluff-008, mat-002, err-001, err-003) with both `c-04` and `c-06`. Change mis-003 to "a cadence of 90 rpm", or tag bluff-007 with `c-03`. Reword mcq-009 so it does not state the ratio ("A 50-tooth chainring drives a 20-tooth cog on a 2.1 m wheel. How far does one pedal turn roll?").

### [major] Core concept c-04 (Gear ratio, importance 3) is under-covered

c-04 has 8 items. The importance-2 concepts c-02 (15), c-08 (12) and c-05 (10) all have more, which goes against guide §5 ("core concepts (importance 3) have the most"). Some items that are about the ratio are tagged elsewhere: tf-005 "A bigger rear cog gives a lower gear ratio" (c-05) and mcq-015 (c-05). Two of the 8 c-04 items are weak (term-015 "Teeth", term-002 drawability 1).
Suggested fix: retag tf-005 and mcq-015 to include c-04. Add the new-number apply items from the first finding under c-04. Trim c-02 terms (term-007 "Chain", term-015 "Teeth" or term-014 "Descent").

### [major] lab-001: distractor "Cog" can be defended for the Cassette slot

The six hidden blocks (p4-b2 Front derailleur, b3 Chainring, b4 Chain, b5 Cassette, b6 Crank, b7 Rear derailleur) are sensible. They are all real part labels of 30 characters or less, I checked the bboxes and none overlap, and the title, caption and page number are correctly left out. Front and rear derailleur are told apart by their position. However, slide 5 says "The rear cogs together form the cassette", and the cassette pointer on slide 4 points at concentric cogs, so a player who puts "Cog" on that slot is arguably right.
Suggested fix: replace "Cog" with "Cable" (slide 7, "changes the cable tension", not drawn on slide 4). Keep "Shifter". (Possible secondary issue, deck-side: the "Crank" leader line on slide 4 ends at the black block, which reads more like a pedal than the grey crank arm. Mention it to the presenter.)

### [major] term-014 "Descent": an accepted answer is also a taboo word

`acceptedAnswers` contains "downhill" and `taboo` also contains "downhill". The taboo list must not contain the word or its accepted equivalents, so the explainer is forbidden from saying an answer that would count as correct. The term is also trivia: it appears once, as a table cell ("Hardest, for descents"), and is not a deck concept.
Suggested fix: replace it with a deck term such as "Cable" or "Ramps" (slide 7), or "Middle cog". If you keep it, drop "downhill" from the taboo list and use "down", "slope", "fast", "hill", "brake".

### [major] bluff-003: computable, not surprising, correct variants rejected, decoys too close

The prompt gives both tooth counts, so anyone with a phone calculator gets 50 / 11 = 4.545…. This is a maths question, not a bluff. `acceptedAnswers` is empty, so the correct inputs "4.545", "4.5" and "4,55" are not matched and would be accepted as "lies". The decoys "4.45" and "4.60" are within ±0.1 of the truth, which breaks the "clearly distinct" rule for numbers.
Suggested fix: drop it (bluff-002 already covers the 50 / 11 row) or turn it into an mcq. If you keep it, accept ["4.545", "4.5", "4.55", "4,55"] and use decoys such as "3.85", "5.20", "6.10".

### [major] bluff-005: no context, so the sentence cannot be answered as a stand-alone prompt

"You give up a few overlapping gears, but you lose no useful ____." does not say what you are doing (avoiding cross-chaining). Without slide 12 on screen, "speed" or "power" are just as sensible fill-ins. It is also labelled d3 understand but is a word-completion of a slide sentence.
Suggested fix: "If you avoid cross-chaining, you give up a few overlapping gears but lose no useful ____." Set d2 remember.

### [major] mcq-019: the prompt points to the answer

"You ride a hill using only the **extreme cogs of the cassette**…" Option C "Prefer the middle of the **cassette**" is the only option that shares vocabulary with the prompt, and the prompt is just the negation of the slide 11 bullet "Prefer the middle of the cassette to the extreme cogs."
Suggested fix: use a scenario without the key words, for example "On a climb you keep jumping between the biggest and smallest rear cog. Which deck advice are you ignoring?". Or turn it into "Which cogs does the deck prefer on a hill?" at d1.

### [major] Implausible or joke distractors at difficulty 2 (mcq-002, mcq-018, plus mcq-014, mcq-017)

- mcq-002 (d2): "Making every road feel like a hill" is a joke and "Making the bike weigh less" is not plausible, so only 2 options are left.
- mcq-018 (d2): "Stamp on them as hard as possible" and "Pedal backwards slowly" are joke options.
- mcq-014: "The wheel spokes". mcq-017: "About 150 to 170 rpm" is not a realistic cadence.

The guide allows at most 1 joke per 10 items, and only at d1.
Suggested fixes: mcq-002 use "Making pedalling always easier", "Keeping the wheel speed the same". mcq-018 use "Pedal harder so the chain jumps across", "Shift the front derailleur at the same time". mcq-014 use "The rear derailleur's cable". mcq-017 use "About 40 to 60 rpm", "About 100 to 120 rpm".

### [major] oddOneOut: the odd item is obvious without the talk (odd-001, odd-002, odd-003)

- odd-001: "Cadence" is the only option that is not a physical object, so it is a category error anyone can spot. Also, the prompt uses "NOT", while pop-quiz shows its own prompt "Which one does not belong?".
- odd-002: "Smoother shifting" is the only positive among three problems.
- odd-003 (d3 evaluate): "Wait until you are stuck to shift" is the only option that is bad advice by common sense.

Suggested fix: make the odd item a near-miss from the deck. odd-001: Chainring / Cassette / Crank / **Shifter** (on slide 7, not on the slide-4 drivetrain diagram). odd-002: Extra wear / More noise / Chain drop under load / **Lower gear ratio**. odd-003: Shift down early / 70 to 90 rpm / Middle of the cassette / **Use the biggest chainring** (contradicts slide 12 with big cogs). Relabel odd-003 to d2 understand.

### [major] directorHints: avoiding sketch-it contradicts the item data

The `avoidModes` reason for sketch-it is "Most terms are mechanical parts or abstract ratios that are hard to draw". But 13 of the 15 terms have drawability ≥ 2 and 7 have drawability 3 (chainring, cassette, cog, chain, crank, descent, teeth). Concrete bike parts are exactly the guide's own example of drawability 3 ("gear, chain").
Suggested fix: remove sketch-it from `avoidModes`, or lower the drawability ratings if you really think so (I do not). Consider adding `dont-say-it` to `suggestedArc` (15 terms are available).

### [minor] directorHints: single-item rounds

`suggestedArc` includes label-it (1 label item) and put-in-order (1 ordering item). Each round would be a single item (45 s and 40 s). That is acceptable for a small deck, but say "single item" in the reason, or merge the two into one "slide" round.

### [minor] err-003: explanation arithmetic is slightly off

The explanation says "4.55 x 2.1 = 9.55 m", but 4.55 x 2.1 = 9.555. The table value comes from the unrounded ratio, 50 / 11 x 2.1 = 9.545 ≈ 9.55. A player who checks will notice.
Suggested fix: "50 / 11 ≈ 4.55; x 2.1 m ≈ 9.55 m per pedal turn. 6.55 is far too low for the hardest gear."

### [minor] err-002: decoy p9-b12 does not match the target's style

The target "40.3" is a single bold value label. Decoys b6 "25.2" and b8 "10.1" match, but b12 "50 / 20 ratio 2.50" is a two-line axis label with a smaller font. The re-rendered boxes will look different (this does not give away the target, but it is uneven). Note also that ingest merged p9-b11 ("34 / 34 ratio 1.00" + formula), so it is not usable as a decoy.
Suggested fix: use p9-b7 "20" or p9-b9 "10" (axis tick labels) as the third decoy, or keep only two value-label decoys plus one tick. err-002 itself is fine: it is single-change, and it is detectable because the bar clearly rises above the 40 gridline and the formula gives 40.32.

### [minor] spotError coverage

err-001 (p8-b11 "Easiest" → "Hardest") and err-003 (p8-b25 "9.55" → "6.55") are both on slide 8, and slide 4 has none. All three spotErrors are single-change and detectable:
- err-001: the ratio is 1.00 and the table would then contain two "Hardest" rows.
- err-002: bar height.
- err-003: needs 4.55 x 2.1. Because 6.55 still increases down the column, a monotonicity check does not catch it, so d3 is fair.

Suggested fix (optional): add a slide-4 item that swaps "Cassette" ↔ "Chainring" on p4-b5 with decoys b3, b4, b6, b2. The diagram makes it detectable (the cassette is the small set of cogs at the rear).

### [minor] mcq-022: the correct option is the only verbatim slide sentence and the longest

"The chain may drop off when shifting under load" (47 characters) against 35 to 40 for the others, and it echoes slide 12 word for word.
Suggested fix: shorten it to "The chain may drop off" and make the distractors deck-flavoured, e.g. "It wears the cassette's teeth flat", "It lowers your cadence".

### [minor] mcq-024: answerable without the talk, too easy for d2

Anyone knows the chain links the front ring to the rear cogs. Set d1, or ask "Which part on the diagram sits on the same axle as the crank?" (chainring).

### [minor] Misconception seeds are mostly jokes, not believable errors (mis-001, mis-002, mis-005, mis-008)

For example "A music tape for the bike computer", "It jumps over when it gets bored", "The chain gets dizzy from crossing over", "So the bike can climb walls without effort". The guide asks for 3 believable but wrong explanations (funny is welcome). mis-003, mis-004 and mis-006 are good examples ("The bike moves at 80 km/h", "Pedals get lighter at a higher ratio").
Suggested fix: keep at most one joke per item. For example, mis-008 could use "It makes pedalling much harder"; mis-002 could use "The set of chainrings at the front"; mis-005 could use "The chain is lifted by the front derailleur".

### [minor] mis-002, mis-006, mis-007 wording

- mis-002 is a "What is…" definition, not a why/how question. Use "Why are the rear cogs grouped into a cassette?", or replace it with "How does the cassette change the gear ratio?".
- mis-006 truth says "wheel length". The deck says "Wheel circumference 2.1 m", so use "wheel circumference".
- mis-007 truth adds "you also ease off the pedals while the chain moves", which does not answer "why before instead of on". Use "Shifting early keeps a steady cadence of 70 to 90 rpm instead of shifting under heavy load mid-climb."

### [minor] Term taboo and accepted-answer details

- term-003 and term-005: "teeth" and "toothed" are both taboo (the same word stem). Replace one with "ring" / "cassette".
- term-007 "Chain": the evidence quote is the cog definition, and the taboo word "links" is not in the deck. term-008 "Crank": the taboo words "arm" and "leg" are not in the deck, and the evidence is the chainring definition.
- term-006 "Derailleur": the taboo word "cassette" is weak. "mechanism" and "cog" are the deck words.
- term-013: the accepted answer "wheel size" is not a deck synonym (it usually means diameter). Remove it.
- term-001 "Cadence" with drawability 2 is generous. Use 1.
- term count is 15, below the target of 16 (noted in notes.md; acceptable).

### [minor] mat-001: right-side lengths are uneven and there is a word cue

The right-side texts range from 22 characters ("The rear cogs together") to 51 ("How fast you pedal, in crank revolutions per minute"). "Chain run at a steep sideways angle" ↔ "Cross-chaining" shares "chain". The set also repeats the answers of mcq-004, mcq-005, mcq-006, mcq-007, mcq-020 and tf-003 (it carries all those concept ids, so the director can separate them).
Suggested fix: shorten the definitions to 25 to 40 characters each ("Crank turns per minute", "Chainring teeth / cog teeth", "All rear cogs together", "Moves the chain between cogs", "Chain at a steep sideways angle").

### [minor] op-002 is not a real trade-off

The deck says plainly "shift before you need to" (slides 11 and 13), so the slider has a right answer. It is also the fifth item on the same fact (mcq-016, tf-007, odd-003, mis-007).
Suggested fix: replace it with a real trade-off from the deck, for example "Keeping a steady 70 to 90 rpm matters more than riding in the fastest gear you can push". Or drop it (opinion allows 0 to 4).

### [minor] Weak bluff items (bluff-001, bluff-004, bluff-006, bluff-007)

- bluff-004: "rub on the front ____" leaves few believable lies (front wheel or front chainring).
- bluff-006 ("easy ____" → cruising) and bluff-007 (chart cadence 80) are trivia about table and chart labels.
- bluff-001 ("one to ____ chainrings") is not surprising.

Suggested fix: prefer the surprising numbers, e.g. "In the hardest gear on the table, one pedal turn rolls the bike about ____ metres" (9.55, already bluff-002), "At 80 rpm the 48 / 12 gear gives about ____ km/h" (40.3). For bluff-004, blank "derailleur" without the word "front" in the prompt.

### [minor] Very short evidence quotes

bluff-002 "9.55", bluff-003 "4.55", bluff-008 "2.10", err-002 "40.3" and mcq-008 "50 / 20 = 2.50" are below the 3-to-15-word guideline and not distinctive ("2.10" could be any cell). Use the footer sentence or a full row, e.g. "Wheel circumference 2.1 m. Example: 50 / 20 = 2.50", or a `visual` description of the row.

### [minor] Redundant recall items

The cadence definition is asked 4 times (mcq-004, tf-003, term-001, mat-001). "Low or high gear: easy or hard, little or more speed" is asked 4 times (mcq-003, tf-001, mcq-015, tf-005). The ordering steps are pre-revealed by mcq-013's options (same concept). Replace two of these with the new apply items above.

## Coverage

- The concepts match the deck's main ideas, and the importance ratings are sensible (gear ratio and ratio/speed are the core). The c-04 / c-06 split is somewhat artificial: both live on slide 8, which causes most of the cross-concept give-aways above. Consider merging them, or tagging slide-8 items with both.
- Over-represented: c-06 (17 items, much of it table-cell recall) and c-02 (15, of which 8 are single-word terms). Under-represented: c-04 (8, core) and c-03 Cadence (5, acceptable for a single-definition concept).
- Slide content without a good item: slide 3's core idea, "Your legs work best at a steady pedalling speed", only gets recall items (mcq-001, mis-001). A scenario such as "Your cadence drops to 50 rpm on a climb. What should you do?" would connect c-01, c-03 and c-07. Slide 12's "shift under load" is not connected to slide 11's "ease off the pedals", which would make a good analyze item.
- Slide classification: slide 7 is marked `text`, but it is a numbered process. That is fine, because the schema has no `process` kind and ord-001 covers it correctly (5 steps, order clear, all steps ≤ 60 characters). Slide 10 is correctly excluded as a build step of 11.
- Label item (slide 4): the six blocks are the right choice, with no overlaps and no titles or captions. Only the "Cog" distractor needs changing.
- spotError items: all single-change and detectable; see the findings for decoy style and slide coverage.

Totals: 0 critical, 11 major, 14 minor.

## Fixed

All 11 majors and 13 of 14 minors were fixed (2026-12-15). Validator after fixes: 0 errors / 0 warnings; 91 items, mcq 32, truefalse 12; apply/analyze/evaluate share of mcq+truefalse 15 of 44 (34%).

- [major] Bloom labels and difficulty inflated: relabelled mcq-008/009/010/013/015/021, tf-007 to remember, mcq-011/tf-006/odd-003 to understand, bluff-005 to d2; added mcq-025..032 and tf-009..012 (apply/analyze, new tooth counts, hill scenarios).
- [major] Give-aways between concepts: slide-8 items tagged c-04 + c-06; mcq-009 reworded; mis-003 uses 90 rpm; bluff-007 and mcq-017 also tagged c-03 / c-07.
- [major] c-04 under-covered: retagged tf-005, mcq-015, mis-002 and slide-8 items, plus new items; c-04 has 30 items (c-02 has 16).
- [major] lab-001: "Cog" distractor replaced by "Cable". (Deck-side crank leader line left for the presenter.)
- [major] term-014: replaced "Descent" with "Cable" (taboo list contains no accepted answer).
- [major] bluff-003: kept but accepts 4.545 / 4.5 / 4,55, decoys 3.85 / 5.20 / 6.10, d2; added surprising bluff-009 (40.3 km/h).
- [major] bluff-005: prompt now includes the cross-chaining context, d2 remember.
- [major] mcq-019: scenario prompt without the key words, d2.
- [major] Joke distractors: replaced in mcq-002, mcq-014, mcq-017, mcq-018.
- [major] oddOneOut: odd-001 (Shifter), odd-002 (Lower gear ratio), odd-003 (Use the biggest chainring) are now deck near-misses; odd-003 relabelled d2 understand.
- [major] directorHints: sketch-it removed from avoidModes; dont-say-it added to the arc (replaced match-up to stay within 8 entries).
- [minor] Single-item rounds: arc reasons now say "single item: one round".
- [minor] err-003 explanation: corrected to "50 / 11 is about 4.55; x 2.1 m is about 9.55 m".
- [minor] err-002 decoy: p9-b12 replaced by p9-b7.
- [minor] spotError coverage: added err-004 on slide 4 (Cassette to Chainring).
- [minor] mcq-022: shortened correct option, new distractors.
- [minor] mcq-024: set to d1.
- [minor] Misconception seeds: jokes reduced in mis-001, mis-005, mis-008; mis-002 rewritten as a how-question with new seeds.
- [minor] mis-002/006/007 wording: fixed ("wheel circumference", mis-007 truth per the reviewer).
- [minor] Term details: taboo lists fixed for term-003, 005, 006, 007, 008; "wheel size" removed from term-013; term-001 drawability 1. Term count stays 15.
- [minor] mat-001: right-side texts shortened to 22 to 31 characters.
- [minor] op-002: replaced with a real trade-off (steady cadence vs fastest gear).
- [minor] Weak bluffs: bluff-004 reworded (blank "front derailleur"), bluff-009 added; bluff-001, 006, 007 kept as is (cheap enough to leave, tagged for separation).
- [minor] Very short evidence quotes: replaced by longer quotes or `visual` descriptions for bluff-002/003/008, err-002/003, mcq-008.
- [minor] Redundant recall items: not removed. Not fixed: the new apply items dilute them, and deleting good items was not requested.

