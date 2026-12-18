# Security policy

## Reporting a vulnerability

Please report vulnerabilities **privately**, not as a public issue: use GitHub's "Report a vulnerability" (Security tab, private advisory) on this repository. Include what you found, how to reproduce it and the version or commit. You should get a first answer within 7 days. We fix confirmed problems before disclosing them and credit you unless you prefer not to be named.

## Supported versions

Afterparty is pre-1.0. Only the latest release (and `main`) gets fixes.

## What is in scope

- The server (`apps/server`): HTTP API, WebSocket room, Studio authentication.
- The web app (`apps/web`) and the ingest and generator packages.
- The Docker image and compose files.

Typical issues: a way to read hidden state before its reveal (other players' answers, correct answers, drawing words), Studio access without the password, path traversal through pack or session ids, uploads that escape their directory, leaking an API key, denial of service that bypasses the rate and size limits.

## Deployment notes (hardening)

- The Studio is open on localhost only. Behind a proxy set `STUDIO_PASSWORD`; the compose file refuses to start without it.
- Do not expose the app port directly; publish the Caddy proxy (HTTPS) as in [docs/deploy.md](docs/deploy.md).
- API keys (`ANTHROPIC_API_KEY`, `OPENAI_API_KEY`) are read from the environment only and are never written to disk or logged.
- Slide images of a pack are served without login because phones need them. Do not put confidential slides into a pack you host publicly.
