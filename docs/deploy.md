# Deployment

Three ways to run Afterparty (topologies A to C in [architecture.md §10](architecture.md)). All serve the same app: the web app and the server on one port (default 2567).

## A. Presenter laptop on the LAN (default)

```bash
pnpm install
pnpm build && pnpm start      # http://localhost:2567
```

Open `/studio` on the laptop (loopback needs no password). Phones open the LAN address shown by the lobby QR code. Guest Wi-Fi often isolates clients from each other: use a phone hotspot, or setup B. Without HTTPS the host screen cannot use the Wake Lock API, so keep the projector laptop awake yourself.

## B. Docker, hosted server with HTTPS (Caddy)

Files: [Dockerfile](../Dockerfile) (multi-stage, Node 22 slim, runs as the non-root `node` user, healthcheck on `/api/health`), [docker-compose.yml](../docker-compose.yml), [Caddyfile](../Caddyfile), [Caddyfile.lan](../Caddyfile.lan), [.env.example](../.env.example).

1. Point a DNS A/AAAA record for your domain at the server and open ports 80, 443 (TCP and UDP).
2. `cp .env.example .env` and set `SITE_ADDRESS` (the domain), `PUBLIC_URL` (`https://` + domain) and `STUDIO_PASSWORD`.
3. `docker compose up -d --build`. Caddy fetches and renews the certificate on its own.
4. Open `https://<domain>/studio`. The browser asks for the Studio password (HTTP Basic, any user name). Behind the proxy the Studio is never open without a password: requests carrying `X-Forwarded-For` do not count as local.

WebSockets (Colyseus) pass through Caddy's `reverse_proxy` unchanged; no extra configuration. Put your decks in the `content` volume: either upload through the Studio, or copy packs in:

```bash
docker compose cp ./content/packs/<slug> afterparty:/data/content/packs/
```

**LAN variant** (no domain, e.g. a Raspberry Pi or a laptop at the venue): set `CADDYFILE=./Caddyfile.lan` and `PUBLIC_URL=http://<LAN IP>` in `.env`. It serves HTTP on port 80 and HTTPS on 443 with Caddy's local CA (browsers warn until the root certificate is trusted). You can also skip Caddy and run only the app: `docker run -p 2567:2567 -e STUDIO_PASSWORD=... -v ap-content:/data/content afterparty`.

**Use the Studio only over HTTPS or on the machine itself.** Studio requests carry the Studio password (HTTP Basic) and the cloud generation request carries your API key; over plain HTTP anyone on the venue Wi-Fi can read both. `Caddyfile.lan` therefore redirects `/studio` from port 80 to HTTPS on 443 (phones keep using plain HTTP). Without Caddy, open the Studio as `http://localhost:2567/studio` on the server machine. Studio POSTs from other sites are refused (D87).

**Optional LibreOffice** (PPTX import in the Studio): `WITH_LIBREOFFICE=1 docker compose up -d --build` adds about 600 MB to the image. Without it, upload PDFs.

### Environment

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `2567` | HTTP and WebSocket port of the app (inside the container) |
| `PUBLIC_URL` | LAN IP + port | address phones open; shown in the QR code. Required by the compose file |
| `STUDIO_PASSWORD` | none | HTTP Basic password for the Studio. Required behind a proxy |
| `CONTENT_DIR` | `/data/content` (image) | holds `packs/` and `sessions/` (volume `content`) |
| `WEB_DIST_DIR` | `/app/apps/web/dist` (image) | built web app |
| `LOG_LEVEL` | `info` | server log level |
| `TRUST_PROXY` | loopback only (`private` in the compose file) | reverse proxies whose `X-Forwarded-For` names the client for rate limits: comma list of IPs, CIDR ranges or `private`. Set it only when the app port is reachable from the proxy alone |
| `MODELS_DIR` | `/data/models` (image) | downloaded local models and `llama-server` (volume `models`, used by the local model manager) |
| `LLAMA_SERVER_PATH` | none | use an existing `llama-server` binary instead of the downloaded one |
| `SOFFICE_PATH` | `soffice` on PATH | LibreOffice executable for PPTX import |
| `AFTERPARTY_OCR_DIR` | `/data/ocr` (image) | Tesseract language data cache for OCR |
| `ANTHROPIC_API_KEY`, `OPENAI_API_KEY` | none | keys for the generator (`pnpm generate`); read from the environment only, never written to disk |

Back up the `content` volume (your packs and session results); `models` can be re-downloaded. Update: `git pull && docker compose up -d --build`.

Local models in a container run on the CPU. For a GPU, run the app on the host (setup A) or point the generator at an external OpenAI-compatible server (LM Studio, vLLM, Ollama on the host).

## C. Development in the devcontainer

`pnpm dev` binds `0.0.0.0`, but VS Code forwards ports only to the host's `localhost`: real phones cannot reach the container. For phone tests run `pnpm build && pnpm start` on the host machine outside the container, or use a tunnel (allowlist it in `.devcontainer/extra-hosts.txt`). Day to day, use Playwright phone emulation (`pnpm playtest`).

## Security notes

- Slide images are public by necessity (phones load them), see [risks.md](risks.md).
- Do not expose port 2567 directly on a public host; publish only Caddy (the compose file uses `expose`, not `ports`, for the app).
- Do not set `STUDIO_PASSWORD` in a file you commit.
