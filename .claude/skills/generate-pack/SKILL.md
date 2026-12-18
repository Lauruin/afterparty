---
name: generate-pack
description: Turn a presentation PDF into an Afterparty quiz pack (pack.json + items/*.json). Use when the user drops a PDF into content/inbox/, asks to "generate a pack/quiz/questions" from a deck, or asks to regenerate a pack with new instructions. In v1 you (Claude Code) are the AI generator.
---

# generate-pack

You turn a deck into game content. Quality matters more than speed: wrong answers ruin sessions.

**Read first (every time):** `docs/question-writing-guide.md` (the rules) and `docs/pack-format.md` (the format). This skill describes _the procedure_; the guide holds _the quality rules_. If they disagree, the guide wins.

## Inputs

- PDF: `content/inbox/<name>.pdf` (or a path the user gives).
- Optional presenter instructions: `content/inbox/<name>.instructions.md` or `content/packs/<slug>/instructions.md`, or wishes the user writes in chat. If the user wrote them in chat, save them to `content/packs/<slug>/instructions.md` first, so they are applied again on regeneration.
- Slug: kebab-case of the file name, `[a-z0-9-]`, max 40 characters (unless the user gives one).

## Procedure

### 1. Ingest

```bash
pnpm ingest content/inbox/<name>.pdf --slug <slug>
```

- If the command does not exist yet, stop and tell the user that task T0.3 in PLAN.md must be done first.
- If it reports "pack exists with same hash", ask the user whether to regenerate (then add `--force`) or to keep the existing pack.
- Copy `content/inbox/<name>.instructions.md` to `content/packs/<slug>/instructions.md` if it exists.
- PPTX works too (`pnpm ingest content/inbox/<name>.pptx`, needs LibreOffice; if it is missing, relay the install hint or ask for a PDF export). Scanned pages are OCRed automatically (`--ocr auto`; first run downloads the language data once).
- Note the warnings (scanned pages, duplicates, notes that do not line up with the PDF pages).

### 2. Read the deck

1. Read `content/packs/<slug>/ingest.json`. Note `pageCount`, pages with `dupOf` (skip them), pages without a text layer, pages with `ocr: true` (text may be misread: do not base label or spot-the-mistake items on it without checking the image) and pages with `notes` (the presenter's speaker notes: use them as context for what the slide means, never as the only evidence, they are not shown to players).
2. Read `instructions.md` if present. These wishes override the default quotas and focus.
3. **Look at every non-duplicate slide image** (`slides/NNN.png`) with the Read tool, in batches of about 10. For each slide, write down in `content/packs/<slug>/notes.md`:
   - `kind` (title, agenda, text, diagram, chart, table, image, quote, closing, other) and whether to `include` it
   - the key facts or claims (in your own words)
   - for diagrams: which text blocks are part labels (block ids from ingest.json)
   - processes or sequences, terms, numbers, debatable claims
     For decks with more than 40 slides, keep `notes.md` updated after each batch, so you can continue after a context reset.

### 3. Concepts

Group the facts into 5 to 15 concepts (guide §2). Assign `importance` and the slides. Write them into `notes.md` first, then into `pack.json` (`concepts`).

### 4. Write `pack.json`

`meta` (with `generator: { by: "claude-code", model: "<your model id>", guideVersion: <from guide> }`), `concepts`, `slides` (one entry per page, including duplicates with `include: false`), `directorHints` (guide §6).

### 5. Write the items, one type at a time

Order: `mcq` → `truefalse` → `oddOneOut` → `ordering` → `matching` → `term` → `bluff` → `misconception` → `label` → `spotError` → `puzzle` → `opinion`.
For each type:

1. Compute the quota (guide §3) and the distribution over concepts (more items for higher importance).
2. Write `content/packs/<slug>/items/<type>.json` (a JSON array). IDs `<prefix>-001` upwards (prefixes in pack-format §4.2).
3. For `quote` evidence, copy text **exactly** from that page's `text` in ingest.json (not from what you saw in the image; the image may differ in whitespace or hyphenation).
4. For `label` and `spotError`, take block ids from that page's `blocks`; check the bbox values so labels don't overlap and decoys are similar in size.
5. Apply the type rules in guide §4 while writing, not afterwards.
   If a quota cannot be met (e.g. the deck has no processes), write the reason in `notes.md`.

### 6. Validate

```bash
pnpm pack:validate <slug>
```
Fix all **errors**. For each **warning**, fix it or write in `notes.md` why it is fine. Repeat until there are 0 errors.

### 7. Self-check

Go through guide §5 item by item. Spot-check at least 10 random items against their slide images.

### 8. Independent review

Start a **fresh subagent** (Agent tool, general-purpose) with this prompt, filled in:

> Use the skill `review-pack` on `content/packs/<slug>`. Write the findings to `content/packs/<slug>/review.md`. Do not edit the pack.

Do not tell the reviewer what you think is weak; it should form its own judgement. Then fix every `critical` and `major` finding, re-validate, and add a "Fixed" note under each finding you addressed in `review.md`.

### 9. Report to the user

A short summary:

- counts per type, difficulty and Bloom split (from the validator stats)
- concepts with importance
- skipped slides and why; quotas not met and why
- the 3 to 5 items you are least sure about (so the presenter checks them first in Studio)
- notes for the presenter (e.g. "slide 12 says X, which looks outdated")

## Regeneration

- Never touch `overrides.json` (presenter edits).
- Keep item IDs stable where an item is unchanged in meaning, so overrides still apply. New items get new numbers; do not reuse numbers of deleted items.
- After regeneration the validator reports orphaned overrides; mention them to the user.

## Don'ts

- Don't invent facts beyond the deck. Don't use outside knowledge to "improve" answers.
- Don't edit `ingest.json`.
- Don't skip looking at the slide images; text alone misses diagrams, charts and emphasis.
- Don't write all items in one huge step; go type by type and validate.
