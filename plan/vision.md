# Vision, principles and glossary

What Afterparty is, the principles every decision follows, and the shared vocabulary. Part of the plan ([CONTEXT.md](CONTEXT.md)); section numbers (§) are kept from the former single PLAN.md.

## 1. Vision and scope

**Problem:** quizzes after presentations are either generic (Kahoot-style multiple choice only) or take the presenter hours to write. Existing AI quiz tools turn PDFs into plain question lists. They ignore the slides themselves, mostly produce shallow recall questions, and offer no modes where players create content.

**Our angle (what makes this different):**

1. **Slide-based modes:** the actual slides are game material (label the diagram, spot the planted error, reorder the process, co-op slide puzzle).
2. **Modes where players write about the material:** fake answers (Fake Out), convincing misconceptions (Confidently Wrong), explaining without key words (Don't Say It), drawing terms (Sketch It).
3. **One pack, many skins:** the same multiple-choice items can be played as a classic quiz, a path runner or a co-op boss fight.
4. **Auto mode by default:** the AI and a rule-based _Session Director_ choose modes, order and items. The presenter can steer (Guided) or take full control (Manual).
5. **Presenter report:** which concepts the room did not understand and which wrong answers were popular.
6. **Self-hostable and open source**, with no AI calls at runtime. In v2, users bring their own API key for generation.

**In scope for v1 (M0 to M6):** PDF input, AI generation done by Claude Code (an agent in this repo), local or self-hosted server, one visual theme ("Doodle"), English UI with i18n infrastructure, up to ~150 players per room (some modes switch to teams above a threshold).

**Out of scope for v1:** in-app AI generation (M7), accounts and logins, persistent cross-session progression (M7+), PPTX input (M7), native apps, monetisation.

## 2. Principles (apply to every decision)

1. **Content and game are separate.** The AI produces a _pack_; the engine plays packs. Modes never call an LLM.
2. **The server is authoritative.** Clients only render state and send intents. Scoring happens on the server.
3. **No secrets in shared state.** Correct answers, other players' private data and drawing words are never in the broadcast room state before their reveal phase.
4. **Learning beats game fluff.** Every mode declares `secondsPerItem`. Avoid modes where players spend most of the time not thinking about the material.
5. **Projector first.** Big text, high contrast, colour plus shape encoding, and nothing that relies on sound.
6. **Phones are cheap and flaky.** Light controller bundle, tap over drag, survive locks and reconnects.
7. **Permissive licenses only.** Code dependencies MIT, Apache-2.0, BSD or ISC (LGPL only as a dynamically linked native dependency, such as libvips in sharp). Assets CC0, CC-BY or OFL. Record every asset in `assets/CREDITS.md`.
8. **Simple before clever.** Pick the boring solution, write a test, move on.

## 3. Glossary

| Term                 | Meaning                                                                                                 |
| -------------------- | ------------------------------------------------------------------------------------------------------- |
| **Deck**             | The presenter's PDF                                                                                     |
| **Ingest**           | Deterministic step: PDF → slide images, text blocks with bounding boxes (`ingest.json`)                 |
| **Pack**             | AI-generated game content for one deck (`content/packs/<slug>/`)                                        |
| **Item**             | One unit of content (a multiple-choice question, a term, a label task...), with a `type`                |
| **Mode**             | A game type that consumes certain item types (e.g. `pop-quiz` consumes `mcq`, `truefalse`, `oddOneOut`) |
| **Round**            | One mode played with a set of items                                                                     |
| **Session**          | A full game: lobby → rounds → final results                                                             |
| **Session plan**     | The ordered rounds of a session, produced by the Session Director                                       |
| **Session Director** | Rule-based planner that builds the session plan (Auto mode) from pack + constraints                     |
| **Host screen**      | The shared big screen (projector), route `/host/:code`                                                  |
| **Controller**       | A player's phone, route `/play/:code`                                                                   |
| **Studio**           | Presenter UI to review packs and set up sessions, route `/studio`                                       |
| **Presenter remote** | Presenter's phone view for moderation and control, route `/remote/:code` (M4)                           |
| **Phase**            | A timed step inside a round (e.g. `question`, `answer`, `reveal`)                                       |
