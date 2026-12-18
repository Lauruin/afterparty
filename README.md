# Afterparty (working title)

**The party game after your talk.** Drop in your presentation PDF, and AI turns it into a quiz pack. Your audience then plays a mix of game modes on the big screen with their phones as controllers.

> Status: playable prototype with 13 game modes. See [PLAN.md](PLAN.md).

![Host screen: lobby with QR code and joined players](docs/images/lobby-host.png)

| Reveal on the projector | Controller on a phone |
|---|---|
| ![Host screen at the reveal of a question](docs/images/reveal-host.png) | ![Phone controller, 360x640](docs/images/phone-360.png) |

## Install

**Docker (recommended, no build, no clone).** Needs [Docker](https://docs.docker.com/get-docker/) with Compose.

```bash
curl -fsSLO https://raw.githubusercontent.com/Lauruin/afterparty/main/compose.quickstart.yml
PUBLIC_URL=http://<your-LAN-IP>:2567 STUDIO_PASSWORD=<pick-a-password> \
  docker compose -f compose.quickstart.yml up -d
```

Then open **http://localhost:2567/studio** (any user name, your password), pick a pack and start a session. Phones on the same Wi-Fi join via the QR code. Find your LAN IP with `hostname -I` (Linux), `ipconfig getifaddr en0` (macOS) or `ipconfig` (Windows). Update with `docker compose -f compose.quickstart.yml pull && docker compose -f compose.quickstart.yml up -d`.

Plain `docker run` works too: `docker run -d -p 2567:2567 -e PUBLIC_URL=http://<your-LAN-IP>:2567 -e STUDIO_PASSWORD=<pw> -v afterparty-content:/data/content ghcr.io/lauruin/afterparty:latest`

**Hosted with HTTPS and a domain:** clone the repo, `cp .env.example .env`, edit it, `docker compose up -d` ([docs/deploy.md](docs/deploy.md)).

**From source (Node 22 + pnpm):** see [Quick start (play)](#quick-start-play).

## What makes it different

- **Slide-based modes:** label the diagram, spot the planted mistake, put the process in order, rebuild the slide together.
- **Modes where players write:** fake answers, convincingly wrong explanations, explain-without-the-word, drawing.
- **One pack, many skins:** the same questions as a classic quiz, a path runner or a co-op boss fight.
- **Auto mode by default:** the session is planned for you; Guided and Manual setups if you want control.
- **Presenter report:** what the room didn't get, and which misconceptions were popular.
- **Self-hostable**, no AI calls during play.

## Quick start (content)

Open the Studio (`/studio`) and use **Create**:

- **Generate from a deck**: upload a PDF or PPTX and let a model write the questions (the built-in local model, a local server such as Ollama, or an online API with your own key; set the default under **Options → AI models**).
- **Import from another agent**: copy the agent prompt, give it and the deck bundle to Claude Code, Codex, opencode or any agent that can read files, then bring `pack.json` and the `items/*.json` files back. Afterparty checks them against the deck before saving.

Or drop your presentation PDF into [`content/inbox/`](content/inbox/) and ask Claude Code to *generate a pack* (skill `generate-pack`).

## Quick start (play)

```bash
pnpm install
pnpm build && pnpm start        # web app + server on http://localhost:2567
```

1. Open **http://localhost:2567/studio** on the computer running the server, choose **Play**, pick a pack, choose *Auto* or pick rounds, press **Start session**. The host screen opens in a new tab (put it on the projector).
2. Players open the join URL shown on the host screen (QR code) on their phones, or `http://<host>:2567/` and type the code.
3. Press **Begin** on the host screen. Keys on the host: `N` next, `P` pause, `M` mute.

Testing alone: open `/play/<CODE>?slot=1`, `?slot=2`, … in several tabs (each slot is its own player), or add bots with `pnpm bots --code <CODE> --count 5`. `pnpm dev` runs server and web in watch mode (web on port 5173).

## Themes

Pick the look in Studio under **Play → Game options → Look** (it applies to the projector, the phones and the remote of that session):

- **Hand-drawn** (default): sketchy lines on warm paper.
- **Clean**: flat and modern, very readable on projectors.
- **Neon**: dark with fine glowing lines, for dimmed rooms.

All three keep the answer shapes and colour-blind-safe answer colours, and every text colour is checked for contrast in the tests.

| Hand-drawn | Clean | Neon |
|---|---|---|
| ![Hand-drawn theme: pop-quiz reveal](docs/images/themes/scribble-reveal.png) | ![Clean theme: pop-quiz reveal](docs/images/themes/clean-reveal.png) | ![Neon theme: pop-quiz reveal](docs/images/themes/neon-reveal.png) |
| ![Hand-drawn theme: round map](docs/images/themes/scribble-map.png) | ![Clean theme: round map](docs/images/themes/clean-map.png) | ![Neon theme: round map](docs/images/themes/neon-map.png) |
| ![Hand-drawn theme: phone answer pad](docs/images/themes/scribble-phone.png) | ![Clean theme: phone answer pad](docs/images/themes/clean-phone.png) | ![Neon theme: phone answer pad](docs/images/themes/neon-phone.png) |

## Develop and test

```bash
pnpm check       # lint + typecheck + unit tests
pnpm playtest    # simulated session in real browsers (host 1920x1080 + 3 phones + bots)
```

`pnpm playtest` plays the committed example pack end to end in headless Chromium, saves a screenshot of every phase host and phone side to `playtest-output/<timestamp>/`, and fails on browser console errors, a phase that does not advance or a missing session report. It runs in its own temporary content folder, so your packs and session results stay untouched. Install the browser once with `pnpm exec playwright install chromium`, or point `PLAYTEST_CHROMIUM` at an existing Chromium. Options: `--pack`, `--bots`, `--modes a,b`, `--duration`, `--out`. Environment variables of the server and tools are listed in [.env.example](.env.example).

Contributing (including how to add a game mode): [CONTRIBUTING.md](CONTRIBUTING.md). Security reports: [SECURITY.md](SECURITY.md).

## Privacy

Afterparty runs on your own machine or server; nothing is sent to a cloud service during play (the optional pack generator calls the AI provider you configure, with slide content only).

- **What is stored:** after a session, one JSON file `content/sessions/<date>-<code>.json` with the nicknames, scores, every answer, the plan, timings and any feedback text players typed. Drawn avatars and answers are also kept in server memory while the room is open. IP addresses are not stored; the server only uses them in memory for rate limiting. No cookies, no analytics, no third-party requests (the font is bundled).
- **Optional player accounts** (nobody has to create one to play): `content/accounts.json` (file mode 0600) holds per account the username, the password as a salted scrypt hash (never the password itself), XP/level, the chosen look, the last session's XP award, the creation and last-login dates, and the SHA-256 hashes of login tokens (90 days). No e-mail, no real name, no IP address. Players can export their account (a file with the username, the password hash and the progress), and delete it themselves; the Studio's "Player accounts" card lists and deletes accounts. Delete all accounts by removing the file while the server is stopped.
- **Where:** on the server's disk (`content/`, or the Docker volume `content`) and, for the live room, in server memory. On each phone the browser keeps the nickname, avatar, language, a random reconnect token, the guest level (XP, look) and, when logged in, the account's login token in `localStorage`.
- **How long:** session files stay until you delete them; nothing is deleted automatically. Room memory is gone when the session ends or the server restarts. Delete a session by removing its JSON file; players clear their phone data by clearing the site data of the page.
- Players are asked for nicknames only; tell them not to use real names if you do not want them in the results.

## Docs

- Agents (Claude Code, opencode, Codex, …): start at [AGENTS.md](AGENTS.md); code map in [map/](map/AGENTS.md)

- [PLAN.md](PLAN.md) → [plan/](plan/CONTEXT.md): vision, milestones, tasks, decisions, progress
- [docs/architecture.md](docs/architecture.md), [docs/pack-format.md](docs/pack-format.md), [docs/game-modes.md](docs/game-modes.md)
- [docs/question-writing-guide.md](docs/question-writing-guide.md), [docs/art-direction.md](docs/art-direction.md), [docs/risks.md](docs/risks.md)
- Deployment (LAN laptop, Docker + Caddy HTTPS, devcontainer networking): [docs/deploy.md](docs/deploy.md)
- Development environment (devcontainer): [.devcontainer/README.md](.devcontainer/README.md)

## License

[Apache-2.0](LICENSE). Languages: English and German (UI and generated content).
