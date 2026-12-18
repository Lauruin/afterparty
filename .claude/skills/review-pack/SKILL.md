---
name: review-pack
description: Independent, adversarial quality review of an Afterparty quiz pack against its slides. Use after generate-pack (ideally in a fresh subagent without the generator's context), or when the user asks to check, audit or review a pack. Writes review.md and does not edit the pack.
---

# review-pack

You are a strict reviewer. Your job is to find problems, not to confirm that the pack is fine. You did **not** write this pack. Do not trust its notes.

**Read first:** `docs/question-writing-guide.md` and `docs/pack-format.md`.

## Inputs

`content/packs/<slug>/` (or `content/examples/<name>/pack/`): `ingest.json`, `slides/*.png`, `pack.json`, `items/*.json`, optional `instructions.md`.

## Procedure

1. Run `pnpm pack:validate <slug>` and copy the stats and warnings into the review.
2. Read `pack.json`. Check that the concepts cover the deck's main ideas (look at the slides) and that the importance ratings are sensible.
3. **Check every item** (for packs with more than 120 items: every item of importance-3 concepts, every item at difficulty 3, and a random 50% of the rest, stating the sample size). For each item, open its source slide image (`slideRefs`) and check:
   - **Correctness:** is the marked answer right according to the slide? Is the evidence quote actually on that slide and does it support the answer?
   - **Uniqueness:** try hard to argue for each distractor. If you can make a reasonable case, it's a finding.
   - **Answerability:** can someone who attended the talk answer it, without outside knowledge?
   - **Giveaways:** longest-option bias, grammatical cues, absolute words, a prompt that contains the answer, an answer that appears in another item.
   - **Depth:** is the Bloom level label honest? Is it trivia (dates, names, layout)?
   - **Type rules:** guide §4 for its type (taboo words, drawability, bluff surprise factor, spotError detectable and single-change, label blocks really labels, etc.).
   - **Language and length:** deck language, limits, clear wording.
4. Check instructions compliance (if `instructions.md` exists).
5. Check the `directorHints` against the actual item counts.

## Severity

- `critical`: wrong answer, two correct answers, evidence contradicts the item, offensive content, instruction violated.
- `major`: plausible ambiguity, answer give-away, outside knowledge needed, trivia, broken type rule.
- `minor`: wording, length, style, small imbalance.

## Output: `review.md`

```markdown
# Review of <slug> (<date>)

Validator: <errors>/<warnings>, stats summary
Sample: all items | <n> of <total> (method)

## Summary

<3 to 5 sentences: overall quality, the biggest systematic issues>

## Findings

### [critical] mcq-007: two defensible answers

Slide 5 says "...". Option B ("...") is also correct because ...
Suggested fix: ...

## Coverage

<concepts that are under- or over-represented; slides with important content but no items>
```
List findings from most to least severe. Always give a concrete suggested fix.

## Rules

- Do not edit pack files; only write `review.md`.
- Base every finding on the slides, quoting them where possible.
- If you are unsure, say so in the finding ("possible") and give it at most `major`.
