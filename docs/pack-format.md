# Pack format

A **pack** is everything the game needs to play one deck. It is produced in two steps: **ingest** (deterministic, from the PDF) and **generation** (AI). The Zod schemas in `packages/pack-schema` are the executable version of this document. Keep both in sync.

## 1. Folder layout

```
content/packs/<slug>/
  ingest.json          written by `pnpm ingest` (never edited by hand or by AI)
  slides/001.png       1600 px wide, host screen
  slides/001.webp      800 px wide, phones
  slides/001.debug.png only with --debug: text block boxes drawn on top
  instructions.md      optional, presenter's free-text wishes (input to generation)
  notes.md             optional, generator's working notes (large decks)
  pack.json            written by the generator: meta, concepts, slide info, director hints
  items/<type>.json    written by the generator: one JSON array per item type
  overrides.json       written by Studio: presenter edits (never by the generator)
  review.md            written by the review-pack skill (or the in-app generator's review step)
  .cache/generator/    in-app generator step cache (resume after cancel; safe to delete)
```

`<slug>`: lowercase kebab-case from the PDF file name, `[a-z0-9-]`, max 40 characters.
Slide indices are **1-based** everywhere, matching the page numbers people see.

## 2. `ingest.json`

```ts
{
  schemaVersion: 1,
  sourceFile: string,          // original file name
  pdfSha256: string,
  pageCount: number,
  createdAt: string,           // ISO 8601
  deckPalette: string[],       // hex colours, most prominent first, max 6
  pages: Array<{
    index: number,             // 1-based
    width: number, height: number,   // PDF units
    image: string,             // "slides/001.png"
    imageSmall: string,        // "slides/001.webp"
    hasTextLayer: boolean,
    ocr?: true,                // blocks come from OCR (scanned slide), not from a text layer (hasTextLayer is then true)
    dupOf: number | null,      // this page is an earlier build step of page <dupOf>
    text: string,              // all block texts joined in reading order with "\n"
    blocks: Array<{
      id: string,              // "p3-b7" (page 3, block 7); stable for the same PDF
      text: string,
      bbox: [x: number, y: number, w: number, h: number],  // normalised 0..1, origin top-left
      fontSize: number         // normalised: font height / page height
    }>,
    notes?: string             // PPTX input only: speaker notes of the slide, paragraphs joined with "\n"
  }>
}
```

### 2.0 Input formats

- **PDF**: `pnpm ingest deck.pdf`. `sourceFile` and `pdfSha256` describe the PDF.
- **PPTX** (T7.2): `pnpm ingest deck.pptx`. LibreOffice renders the PDF (`soffice --headless --convert-to pdf`; found on `PATH` or via env `SOFFICE_PATH`, otherwise the command fails and says how to install it). `sourceFile` and `pdfSha256` describe the **PPTX** (the converted PDF is not kept and its bytes may differ between runs). Speaker notes are read from the PPTX itself (`ppt/notesSlides/*.xml`, mapped to slides through `ppt/presentation.xml` and the slide `.rels`) into `pages[].notes`; hidden slides are not in the PDF and so do not count. Notes are context for the generator only: they never appear in a game and are not slide evidence. `notes` and `ocr` are optional, so older packs stay valid.
- **OCR** (T7.3, `--ocr auto|off|force`, default `auto`): a page whose text layer has fewer than 12 characters is rendered and recognised with tesseract.js (languages `eng+deu`); the result replaces its blocks (same shape, bbox from the recognised line boxes, lines below 55 % confidence dropped) and sets `ocr: true`. `force` OCRs every page, `off` never. Language data is cached in `.cache/tesseract` (override with `--ocr-dir` or env `AFTERPARTY_OCR_DIR`); the first OCR run downloads it once, so ingest needs network then. Nothing is fetched while a game runs. If the data cannot be loaded, `auto` warns and continues without OCR, `force` fails. OCR text is noisier than a text layer: review label and spot-the-mistake items on such slides.

### 2.1 Text normalisation

Block text: whitespace collapsed to single spaces, trimmed, ligatures expanded (`ﬁ`→`fi`), soft hyphens removed, hyphenation at line ends joined (`gear-\nbox` → `gearbox` only if the line break was inside the block).

### 2.2 Block merging algorithm (pdf.js text items → blocks)

1. Convert each text item to a box in page space (use the item's `transform` and `width`/`height`; flip y because PDF y grows upwards).
2. **Lines:** sort items by y, then x. Two items are on the same line if their vertical centres differ by < 0.5 × the smaller height **and** the horizontal gap between them is < 1.0 × the larger height. Join with a space if the gap > 0.15 × height, else join directly.
3. **Blocks:** lines join a block if the vertical gap to the previous line is < 0.6 × line height **and** their x-ranges overlap by ≥ 30% of the narrower line **and** the font sizes differ by < 20%.
4. A block that is a single short line (≤ 30 characters) far away from other text is typically a **diagram label**. Keep it separate; never merge across a gap > 1.5 × line height.
5. Block IDs are assigned in reading order (top-to-bottom, then left-to-right in columns).

## 3. `pack.json`

```ts
{
  schemaVersion: 1,
  meta: {
    slug: string,
    title: string,                 // deck title (from the title slide or file name)
    language: string,              // BCP-47 of the generated content, e.g. "en", "de"
    sourceFile: string,
    pdfSha256: string,             // must equal ingest.json
    createdAt: string,
    generator: {
      by: 'claude-code' | 'api' | 'import', model?: string, guideVersion: number,
                                           // 'import': written by another agent and imported in Afterparty Studio
      provider?: 'anthropic' | 'openai',   // in-app generation (T7.1): API shape used
      instructions?: string,               // presenter instructions sent with the deck (T7.12), ≤ 4000 chars
      slides?: number[]                    // slides that generated items (T7.13); absent = all, others were context only
    },
    presenterContext?: string      // summary of instructions.md that was applied
  },
  concepts: Array<{
    id: string,                    // "c-01", "c-02" ... ("c-" + at least 2 digits); stable within the pack
    name: string,                  // ≤ 40 chars
    summary: string,               // ≤ 200 chars, shown in recaps and the report
    importance: 1 | 2 | 3,         // 3 = core idea of the talk
    slides: number[]
  }>,
  slides: Array<{
    index: number,
    kind: 'title' | 'agenda' | 'text' | 'diagram' | 'chart' | 'table' | 'image' | 'quote' | 'closing' | 'other',
    title?: string,
    include: boolean,              // false for title/agenda/closing/duplicate slides with nothing to ask about
    conceptIds: string[]
  }>,
  directorHints: {
    deckSummary: string,           // ≤ 400 chars
    audienceGuess?: string,        // e.g. "engineering students"
    suggestedArc: Array<{ modeId: string, reason: string }>,   // 3 to 8 entries
    avoidModes?: Array<{ modeId: string, reason: string }>
  }
}
```

## 4. Items (`items/<type>.json`, each file an array of items of that type)

### 4.1 Common fields (every item)

```ts
{
  id: string,                 // "<type-prefix>-<nnn>", unique in the pack, e.g. "mcq-007"
  type: ItemType,
  conceptIds: string[],       // ≥ 1, must exist in pack.json
  difficulty: 1 | 2 | 3,      // 1 easy recall, 3 needs real understanding
  bloom: 'remember' | 'understand' | 'apply' | 'analyze' | 'evaluate',
  slideRefs: number[],        // ≥ 1, slides where the answer comes from
  evidence: Array<{ slide: number, quote?: string, visual?: string }>,
     // quote: verbatim excerpt of that slide's ingest text (see §6, warning 1); visual: description if the evidence is in an image
  explanation: string,        // ≤ 200 chars, shown at reveal: WHY the answer is right
  origin: 'ai' | 'manual'
}
```

### 4.2 Type-specific fields

| type (prefix)           | Fields                                                                                  | Limits                                                              |
| ----------------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `mcq` (`mcq`)           | `prompt`, `options: string[]`, `correctIndex`                                           | prompt ≤ 120; 4 options (3 allowed); each ≤ 60; exactly one correct |
| `truefalse` (`tf`)      | `statement`, `isTrue: boolean`                                                          | statement ≤ 120                                                     |
| `oddOneOut` (`odd`)     | `prompt`, `options: string[4]`, `oddIndex`, `reason`                                    | options ≤ 40; reason ≤ 120                                          |
| `ordering` (`ord`)      | `prompt`, `steps: string[]` (correct order)                                             | 3 to 7 steps; each ≤ 60                                             |
| `matching` (`mat`)      | `prompt`, `pairs: {left, right}[]`                                                      | 4 to 6 pairs; left ≤ 30, right ≤ 60                                 |
| `term` (`term`)         | `word`, `acceptedAnswers: string[]`, `taboo: string[]`, `drawability: 1\|2\|3`, `hint?` | word ≤ 30; taboo 3 to 5 words; `drawability` 3 = easy to draw       |
| `bluff` (`bluff`)       | `prompt` (contains `____`), `answer`, `acceptedAnswers: string[]`, `aiDecoys: string[]` | prompt ≤ 140; answer ≤ 40; 2 to 3 decoys ≤ 40                       |
| `misconception` (`mis`) | `prompt`, `truth`, `seeds: string[]`                                                    | prompt ≤ 100; truth ≤ 200; 3 seeds ≤ 120                            |
| `label` (`lab`)         | `slide`, `hiddenBlockIds: string[]`, `distractorLabels: string[]`                       | 3 to 6 hidden blocks; each block text ≤ 30; 0 to 2 distractors ≤ 30 |
| `spotError` (`err`)     | `slide`, `targetBlockId`, `original`, `altered`, `decoyBlockIds: string[]`              | altered length within ±30% of original; 3 to 4 decoys               |
| `puzzle` (`puz`)        | `slide`, `cols`, `rows`                                                                 | `cols` 3 to 4, `rows` 2 to 4                                        |
| `opinion` (`op`)        | `statement`, `leftLabel`, `rightLabel`, `discussionPrompt`                              | statement ≤ 120; labels ≤ 20                                        |

Status (`active`/`disabled`) is **not** in item files; it lives in `overrides.json`.

## 5. `overrides.json`

```ts
{
  schemaVersion: 1,
  items: Record<string /* item id */, {
    status?: 'active' | 'disabled',
    patch?: object,            // partial item (same type), merged shallowly
    editedAt: string
  }>,
  manualItems: Item[]          // items the presenter created; origin = 'manual'
}
```

The loader applies `patch` on top of the generated item and validates the result again. If a regenerated pack no longer contains an overridden id, the override is reported as orphaned (warning) and ignored.

## 6. Validation rules (`pnpm pack:validate`)

**Errors (block usage):**

1. Every file matches its Zod schema; `schemaVersion` is supported.
2. `pack.meta.pdfSha256 === ingest.pdfSha256`.
3. Item ids are unique and match `^<prefix>-\d{3}$` for their type.
4. Every `conceptIds` entry exists; every concept is used by ≥ 1 item.
5. Every `slideRefs`/`slide`/`evidence.slide` exists in `ingest.pages`.
6. Every block id (`hiddenBlockIds`, `targetBlockId`, `decoyBlockIds`) exists **on the referenced slide**.
7. `label`: hidden blocks do not overlap (bbox intersection area < 10% of the smaller box); the slide has `hasTextLayer`.
8. `spotError`: `original` equals the target block's text; `altered !== original`; decoys ≠ target.
9. `mcq`: options are unique after normalisation; `correctIndex` is in range. `oddOneOut` the same.
10. Length limits from §4.2.
11. Each evidence entry has `quote` or `visual`.

**Warnings (shown, do not block):**

1. An evidence `quote` is not found verbatim in the slide text (after whitespace normalisation and case folding). Usually means a paraphrase. Fix it, or switch to `visual` if the text is in an image.
2. Correct-answer position imbalance for `mcq`: any index used for > 40% of items (with ≥ 8 items).
3. `truefalse` balance outside 35 to 65% true.
4. Bloom: more than 60% of `mcq` + `truefalse` are `remember`.
5. Difficulty: fewer than 15% of items at difficulty 3, or more than 50% at difficulty 1.
6. Fewer items than the minimum quotas in question-writing-guide.md §3.
7. Options in an `mcq` differ strongly in length (longest > 2.5 × shortest): the longest option is often the correct one, which gives it away.
8. A `term` appears verbatim in its own `taboo` list or `hint`.
9. Duplicate prompts (normalised Levenshtein similarity > 0.85).

**Stats printed:** counts per type, difficulty and Bloom split, concepts × item counts, slides without items (with `include: true`).

## 7. Example (excerpt)

`items/mcq.json`

```json
[
  {
    "id": "mcq-001",
    "type": "mcq",
    "conceptIds": ["c-02"],
    "difficulty": 2,
    "bloom": "apply",
    "slideRefs": [5],
    "evidence": [{ "slide": 5, "quote": "A smaller rear sprocket gives a higher gear ratio" }],
    "explanation": "Fewer teeth at the back means more wheel turns per pedal turn: higher speed, more force needed.",
    "origin": "ai",
    "prompt": "You switch to a smaller rear sprocket. What happens?",
    "options": [
      "Pedalling gets harder, top speed rises",
      "Pedalling gets easier, top speed rises",
      "Nothing changes, only the chain tension",
      "Pedalling gets easier, top speed drops"
    ],
    "correctIndex": 0
  }
]
```

`items/label.json`

```json
[
  {
    "id": "lab-001",
    "type": "label",
    "conceptIds": ["c-01"],
    "difficulty": 2,
    "bloom": "remember",
    "slideRefs": [4],
    "evidence": [{ "slide": 4, "visual": "Drivetrain diagram with labelled parts" }],
    "explanation": "The chainring is at the pedals, the cassette at the rear wheel, the derailleur moves the chain.",
    "origin": "ai",
    "slide": 4,
    "hiddenBlockIds": ["p4-b2", "p4-b3", "p4-b5", "p4-b6"],
    "distractorLabels": ["Bottom bracket"]
  }
]
```

## 8. Importing a pack made elsewhere

A presenter can have another agent (Claude Code, Codex, opencode, a chat assistant) write the pack and import it in Studio (Create → Import). The deck is uploaded in Afterparty first, so `ingest.json` and the slides always come from Afterparty's own ingest; the agent gets the self-contained prompt (`GET /api/import/prompt`, built from the question writing guide and §3, §4, §6 and §7 of this document) and the deck bundle (`GET /api/import/bundle/<slug>`: `<slug>/ingest.json`, `<slug>/slides/NNN.png`, `<slug>/README.txt`).

**Accepted files** (matched by base name, case-insensitively; folder prefixes are dropped, names are never used as paths): `pack.json`; `items/<type>.json` or `<type>.json` for the 12 item types; or ONE combined JSON document of any name `{ "pack": {...}, "items": { "<type>": [...] } }`. Everything else (`ingest.json`, `overrides.json`, slides, notes) is ignored and listed as such; when nothing usable was sent, the reason another `.json` was not used (its JSON syntax error, a wrong shape) is reported. Sent twice, invalid JSON, nesting deeper than 16 levels or the keys `__proto__` / `constructor` / `prototype` are import errors.

**What the importer overwrites:** `meta.slug`, `meta.sourceFile` and `meta.pdfSha256` (from the deck's `ingest.json`), `meta.createdAt` (import time) and `meta.generator`, which becomes `{ by: 'import', model?, guideVersion }` (`model` = the file's value if a string, trimmed to 100 characters; `guideVersion` = the file's value if an integer, else the current guide version). Items without `origin` get `"ai"`. Everything else is kept as sent.

**Endpoint:** `POST /api/import?slug=<slug>&commit=0|1&replace=0|1` (Studio auth, rate-limited) takes `{ files: [{ name, text }] }` as JSON (≤ 60 files, ≤ 3 MB each, ≤ 6 MB body) or a zip (≤ 12 MB, ≤ 80 entries, ≤ 24 MB unpacked, checked before inflating; each entry is inflated with its declared size as a hard cap). More than 2000 items, more than 5000 evidence entries, or prompts so long or many that the near-duplicate check (warning 9) would block the server for seconds are refused before validation (`import-too-large`). The files are staged next to a copy of the deck's `ingest.json` (and `overrides.json`, so orphaned overrides show up) and checked by `validatePack`, the same code as `pnpm pack:validate`; the answer lists `errors`, `warnings`, `stats`, `accepted` and `ignored` files. With `commit=1` and no errors the files replace the pack's `pack.json` and `items/*.json` (item files of types not imported, and any other `items/*.json`, are removed) and `review.md` notes that no automated review ran; `ingest.json`, slides and `overrides.json` are never touched, and a failed write restores the old files. An existing `pack.json` needs `replace=1`; a running generation job or import for the same pack, or a pack folder that is a symbolic link, is refused with 409.
