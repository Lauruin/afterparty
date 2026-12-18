# Notes: bike-gears

Deck: 14 slides, English, no instructions.md. Ingest warnings: slide 10 is a duplicate (build step) of 11.

## Slides

| #   | kind    | include | key facts                                                                                                       |
| --- | ------- | ------- | --------------------------------------------------------------------------------------------------------------- |
| 1   | title   | no      | title only                                                                                                      |
| 2   | agenda  | no      | agenda                                                                                                          |
| 3   | text    | yes     | legs work best at steady pedalling speed; gears keep it; low gear easy/little speed, high gear hard/more speed  |
| 4   | diagram | yes     | drivetrain side view. Labels: p4-b2 Front derailleur, b3 Chainring, b4 Chain, b5 Cassette, b6 Crank, b7 Rear derailleur (bboxes do not overlap). b1 title, b8 caption, b9 page number are not labels |
| 5   | text    | yes     | cadence, gear ratio, sprocket/cog (cassette = rear cogs)                                                        |
| 6   | text    | yes     | derailleur, cross-chaining, chainring (one to three on most bikes)                                              |
| 7   | text    | yes     | 5-step process of shifting to a bigger rear cog (ordering)                                                      |
| 8   | table   | yes     | 4 gear combos: ratio, metres per pedal turn, typical use; wheel 2.1 m                                           |
| 9   | chart   | yes     | speed at 80 rpm: 10.1 / 25.2 / 40.3 km/h for ratios 1.00 / 2.50 / 4.00; formula                                 |
| 10  | text    | no      | duplicate build step of 11                                                                                      |
| 11  | text    | yes     | hill: shift down early, 70 to 90 rpm, ease off while chain moves, prefer middle cogs                            |
| 12  | text    | yes     | recommendation: avoid cross-chaining; 3 reasons; trade-off                                                      |
| 13  | text    | yes     | summary                                                                                                         |
| 14  | closing | no      | Questions?                                                                                                      |

Only slides 4, 7, 8, 9 were inspected as images in detail (the rest are plain text slides whose ingest text is complete).

## Concepts

c-01 Why bicycles have gears (2), c-02 Parts of the drivetrain (2), c-03 Cadence (2), c-04 Gear ratio (3), c-05 Derailleurs and shifting (2), c-06 Ratio, distance and speed (3), c-07 Choosing a gear on a hill (2), c-08 Avoiding cross-chaining (2).

## Quotas

- All 12 item types are present (after the review fixes). mcq 32, truefalse 12, oddOneOut 3, ordering 1 (only one real process, slide 7), matching 2, term 15, bluff 9, misconception 8 (one per concept), label 1, spotError 4, puzzle 2, opinion 2.
- `term`: 15 < 16 target. The deck is small and has few distinct nouns; extra terms would be filler (min 8 is met). `Teeth`, `Chain`, `Crank` are weak terms but drawable.
- c-03 (Cadence) has only 5 items because the deck gives it a single definition and one number range.

## Warnings and decisions

- Validator: 0 errors, 0 warnings in the final run (one duplicate-prompt warning between bluff-002 and bluff-008 was fixed by rewording bluff-008).
- Items of the same concept that overlap in content (the answer of one can hint at another), kept on identical concept ids so the director separates them: mcq-009/mcq-010 vs bluff-002/bluff-008 (c-06), mcq-017 vs op-002 (c-07), mcq-020/mcq-022/tf-008 vs bluff-004/misconception c-08 (c-08).
- mcq-017 states the 70 to 90 rpm range from slide 11; bluff-007 asks for 80 rpm (slide 9 title). Different concepts-ish, but a session might show both.
- Numbers on slides 8 and 9 are used as given. Table ratio 4.55 for 50 / 11 is rounded (4.545); bluff-003 asks for it as given. mcq-012 uses proportionality of the slide-9 formula.
- spotError err-001 changes "Easiest" to "Hardest" in the 34 / 34 row; the decoy "Hardest, for descents" shares the word, which is intended.
- Slide 4 label item: distractors "Shifter" and "Cable" are deck terms that are not on the diagram.
- Slide 12's last bullet says you "give up a few overlapping gears"; the deck claims no useful range is lost. Used as given in bluff-005 and op-001.

## Review fixes (2026-12-15)

- Bloom labels were relabelled honestly; 12 new apply/analyze mcq/truefalse items (mcq-025..032, tf-009..012) use tooth counts that are not on the slides (36/18, 46/23, 52/13, 36/12, 34/20). Evidence quotes are the formula or rule from the slide.
- All slide-8 items carry both c-04 and c-06 so the director separates them (table cells and the footer example give each other away). bluff-007 carries c-03 and c-07 (mcq-017, mis-003 mention 70 to 90 / 90 rpm).
- Remaining overlaps with the same concept ids: mcq-028/mcq-031/tf-011 and bluff-009/err-002/mcq-011 (slide 9 numbers).
- c-04 now has the most items (30 vs 16 for c-02).
- term-014 is now "Cable" (concept c-05); sketch-it is no longer in avoidModes. label-it and put-in-order are single-item rounds (stated in the arc).
- Validator: 0 errors, 0 warnings.
